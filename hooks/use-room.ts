"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { emitAck, ensureConnected, getSocket } from "@/lib/socket";
import { EV, type ChatMessageView, type JoinSnapshot, type MemberView, type PlaybackSnapshot, type RoomView } from "@/lib/shared/protocol";
import { estimateOffset } from "@/lib/shared/playback";
import type { RoomRole } from "@/lib/shared/permissions";

export type RoomStatus = "connecting" | "joined" | "reconnecting" | "error" | "removed" | "ended";

export interface FloatingReaction {
  id: string;
  userId: string;
  emoji: string;
}

export interface RoomState {
  status: RoomStatus;
  error: string | null;
  room: RoomView | null;
  you: { userId: string; role: RoomRole; muted: boolean } | null;
  members: Map<string, MemberView>;
  playback: PlaybackSnapshot | null;
  messages: ChatMessageView[];
  typing: string[];
  reactions: FloatingReaction[];
  notice: { id: number; message: string } | null;
  /** serverNow = Date.now() + offsetMs */
  offsetMs: number;
  rttMs: number | null;
}

const EMPTY: RoomState = {
  status: "connecting",
  error: null,
  room: null,
  you: null,
  members: new Map(),
  playback: null,
  messages: [],
  typing: [],
  reactions: [],
  notice: null,
  offsetMs: 0,
  rttMs: null,
};

const FATAL = new Set(["ROOM_NOT_FOUND", "BANNED", "NOT_MEMBER", "ROOM_FULL", "NO_PROFILE", "UNAUTHENTICATED"]);

/** Owns the socket lifecycle for one room: join, reconnect, state, and all room actions. */
export function useRoom(roomId: string) {
  const [state, setState] = useState<RoomState>(EMPTY);
  const stateRef = useRef(state);
  stateRef.current = state;
  const offsetRef = useRef(0);
  const versionRef = useRef(-1);
  const typingTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const noticeSeq = useRef(0);
  const leftRef = useRef(false);

  const patch = useCallback((p: Partial<RoomState> | ((s: RoomState) => Partial<RoomState>)) => {
    setState((s) => ({ ...s, ...(typeof p === "function" ? p(s) : p) }));
  }, []);

  const serverNow = useCallback(() => Date.now() + offsetRef.current, []);

  /** NTP-style offset: 5 pings, keep the one with the lowest RTT. */
  const measureClock = useCallback(async () => {
    let best: { offset: number; rtt: number } | null = null;
    for (let i = 0; i < 5; i++) {
      const sent = Date.now();
      const res = await emitAck<{ serverNow: number }>(EV.timePing, {}, 3000);
      const recv = Date.now();
      if (res.ok) {
        const est = estimateOffset(sent, res.serverNow, recv);
        if (!best || est.rtt < best.rtt) best = est;
      }
      await new Promise((r) => setTimeout(r, 60));
    }
    if (best) {
      offsetRef.current = best.offset;
      patch({ offsetMs: best.offset, rttMs: best.rtt });
    }
  }, [patch]);

  const applySnapshot = useCallback(
    (snap: PlaybackSnapshot, force = false) => {
      // Align the server timestamp with our own clock estimate before comparing versions.
      if (!force && snap.version <= versionRef.current) return;
      versionRef.current = snap.version;
      patch({ playback: snap });
    },
    [patch],
  );

  const join = useCallback(async () => {
    const res = await emitAck<{ snapshot: JoinSnapshot }>(EV.join, { roomId }, 10000);
    if (!res.ok) {
      const code = res.code;
      if (code === "OFFLINE" || code === "TIMEOUT") return patch({ status: "reconnecting" });
      return patch({ status: code === "BANNED" ? "removed" : "error", error: res.message });
    }
    const snap = res.snapshot;
    offsetRef.current = snap.serverNow - Date.now(); // rough, refined below by pings
    versionRef.current = snap.playback.version;
    patch({
      status: "joined",
      error: null,
      room: snap.room,
      you: snap.you,
      members: new Map(snap.members.map((m) => [m.userId, m])),
      playback: snap.playback,
      messages: snap.messages,
      typing: [],
      offsetMs: offsetRef.current,
    });
    void measureClock();
  }, [roomId, patch, measureClock]);

  useEffect(() => {
    leftRef.current = false;
    const socket = getSocket();

    const onConnect = () => void join();
    const onDisconnect = () => {
      if (!leftRef.current && stateRef.current.status === "joined") patch({ status: "reconnecting" });
    };
    const onConnectError = (err: Error) => {
      if (stateRef.current.status === "connecting") patch({ error: err.message || "Can't reach the realtime server." });
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("connect_error", onConnectError);

    socket.on(EV.playbackState, (snap: PlaybackSnapshot) => applySnapshot(snap));
    socket.on(EV.playbackHeartbeat, (snap: PlaybackSnapshot) => applySnapshot(snap));
    socket.on(EV.members, (members: MemberView[]) =>
      patch((s) => {
        const next = new Map(s.members);
        // keep history authors (offline, not in the live list) so old messages still resolve
        for (const [id, m] of s.members) if (!members.some((x) => x.userId === id)) next.set(id, { ...m, online: false });
        for (const m of members) next.set(m.userId, m);
        const me = s.you ? members.find((m) => m.userId === s.you!.userId) : undefined;
        return { members: next, you: me && s.you ? { ...s.you, role: me.role, muted: me.muted } : s.you };
      }),
    );
    socket.on(EV.roomUpdated, (room: RoomView) => patch({ room }));
    socket.on(EV.chatMessage, (m: ChatMessageView) =>
      patch((s) => (s.messages.some((x) => x.id === m.id) ? {} : { messages: [...s.messages.slice(-199), m] })),
    );
    socket.on(EV.chatDeleted, ({ messageId }: { messageId: string }) => patch((s) => ({ messages: s.messages.filter((m) => m.id !== messageId) })));
    socket.on(EV.typing, ({ userId, typing }: { userId: string; typing: boolean }) => {
      const timers = typingTimers.current;
      const existing = timers.get(userId);
      if (existing) clearTimeout(existing);
      timers.delete(userId);
      if (typing) {
        timers.set(
          userId,
          setTimeout(() => {
            timers.delete(userId);
            patch((s) => ({ typing: s.typing.filter((u) => u !== userId) }));
          }, 5000),
        );
      }
      patch((s) => ({ typing: typing ? [...new Set([...s.typing, userId])] : s.typing.filter((u) => u !== userId) }));
    });
    socket.on(EV.reaction, (r: FloatingReaction) => {
      patch((s) => ({ reactions: [...s.reactions.slice(-20), r] }));
      setTimeout(() => patch((s) => ({ reactions: s.reactions.filter((x) => x.id !== r.id) })), 3200);
    });
    socket.on(EV.notice, ({ message }: { message: string }) => patch({ notice: { id: ++noticeSeq.current, message } }));
    socket.on(EV.removed, ({ reason }: { reason: string }) => {
      leftRef.current = true;
      patch({ status: "removed", error: reason });
    });
    socket.on(EV.ended, ({ reason }: { reason: string }) => {
      leftRef.current = true;
      patch({ status: "ended", error: reason });
    });

    ensureConnected();
    if (socket.connected) void join();

    const remeasure = setInterval(() => {
      if (stateRef.current.status === "joined") void measureClock();
    }, 30_000);

    const timers = typingTimers.current;
    return () => {
      clearInterval(remeasure);
      timers.forEach(clearTimeout);
      timers.clear();
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("connect_error", onConnectError);
      for (const ev of [EV.playbackState, EV.playbackHeartbeat, EV.members, EV.roomUpdated, EV.chatMessage, EV.chatDeleted, EV.typing, EV.reaction, EV.notice, EV.removed, EV.ended]) socket.off(ev);
    };
  }, [roomId, join, patch, applySnapshot, measureClock]);

  // ----- actions ---------------------------------------------------------
  const actions = useMemo(() => {
    const id = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
    return {
      control: (action: { type: "play" | "pause"; position?: number } | { type: "seek"; position: number } | { type: "rate"; rate: number }) => emitAck(EV.control, { roomId, actionId: id(), action }),
      setVideoUrl: (url: string, title?: string) => emitAck(EV.setVideo, { roomId, actionId: id(), kind: "url", url, title }, 15000),
      setVideoUpload: (uploadPath: string, title?: string) => emitAck(EV.setVideo, { roomId, actionId: id(), kind: "upload", uploadPath, title }, 15000),
      requestSync: async () => {
        const res = await emitAck<{ playback: PlaybackSnapshot }>(EV.syncRequest, { roomId });
        if (res.ok) applySnapshot(res.playback, true);
      },
      mediaUrl: () => emitAck<{ url: string }>(EV.mediaUrl, { roomId }),
      sendChat: (content: string) => emitAck(EV.chatSend, { roomId, clientId: id(), content }),
      deleteChat: (messageId: string) => emitAck(EV.chatDelete, { roomId, messageId }),
      setTyping: (typing: boolean) => {
        const s = getSocket();
        if (s.connected) s.emit(EV.chatTyping, { roomId, typing });
      },
      react: (emoji: string) => emitAck(EV.react, { roomId, emoji }),
      removeMember: (userId: string) => emitAck(EV.memberRemove, { roomId, userId }),
      muteMember: (userId: string, muted: boolean) => emitAck(EV.memberMute, { roomId, userId, muted }),
      setRole: (userId: string, role: "moderator" | "member") => emitAck(EV.memberRole, { roomId, userId, role }),
      transferHost: (userId: string) => emitAck(EV.roomTransfer, { roomId, userId }),
      setLocked: (locked: boolean) => emitAck(EV.roomLock, { roomId, locked }),
      updateRoom: (patchValue: Record<string, unknown>) => emitAck(EV.roomUpdate, { roomId, patch: patchValue }),
      endRoom: () => emitAck(EV.roomEnd, { roomId }),
      leave: async () => {
        leftRef.current = true;
        await emitAck(EV.leave, { roomId }, 4000);
      },
    };
  }, [roomId, applySnapshot]);

  return { state, serverNow, actions };
}
