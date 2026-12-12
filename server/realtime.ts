/**
 * WatchTogether realtime engine (Socket.IO).
 *
 * Principles:
 *  - Server-authoritative: playback state, roles and membership live on the server.
 *  - Every inbound payload is validated with zod; roles are read from server state, never from the client.
 *  - Every privileged event is authorized with lib/shared/permissions.
 *  - Per-user rate limits for chat, playback, reactions and moderation.
 *  - Idempotency: actionId / clientId dedupe so retried events don't apply twice.
 */
import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { z } from "zod";
import {
  EV,
  REACTION_EMOJIS,
  chatDeletePayload,
  chatSendPayload,
  controlPayload,
  joinPayload,
  lockPayload,
  memberMutePayload,
  memberRolePayload,
  memberTargetPayload,
  reactionPayload,
  roomOnlyPayload,
  roomUpdatePayload,
  setVideoPayload,
  typingPayload,
  type ChatMessageView,
  type JoinSnapshot,
  type MemberView,
  type PlaybackSnapshot,
  type RoomView,
} from "../lib/shared/protocol";
import {
  applyControl,
  applyVideoChange,
  currentPosition,
  initialPlayback,
  type PlaybackState,
} from "../lib/shared/playback";
import { can, canActOnMember, type RoomRole } from "../lib/shared/permissions";
import { RateLimiter } from "../lib/shared/rateLimit";
import { isValidUploadPath, parseVideoUrl } from "../lib/shared/video";
import type { AuthUser, MemberRecord, ProfileRecord, RealtimeDeps, RoomRecord } from "./types";

class RtError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

interface RuntimeMember {
  rec: MemberRecord;
  profile: ProfileRecord;
}

interface RuntimeRoom {
  id: string;
  record: RoomRecord;
  playback: PlaybackState;
  members: Map<string, RuntimeMember>;
  sockets: Map<string, Set<string>>; // userId -> socket ids
  typing: Set<string>;
  seen: Set<string>;
  emptySince: number | null;
  persistTimer: NodeJS.Timeout | null;
  dirty: boolean;
}

const roomChannel = (id: string) => `room:${id}`;
const userChannel = (id: string) => `user:${id}`;

function sanitizeText(input: string, max: number): string {
  // strip control characters (keep \n and \t), collapse excessive blank lines
  // eslint-disable-next-line no-control-regex
  const cleaned = input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/\n{3,}/g, "\n\n").trim();
  return cleaned.slice(0, max);
}

export interface RealtimeHandle {
  io: Server;
  close: () => Promise<void>;
  /** test hook */
  runtimeRoom: (id: string) => RuntimeRoom | undefined;
}

export function createRealtime(httpServer: HttpServer, deps: RealtimeDeps): RealtimeHandle {
  const { store } = deps;
  const now = deps.now ?? Date.now;
  const heartbeatMs = deps.heartbeatMs ?? 5000;
  const emptyTtl = deps.emptyRoomTtlMs ?? 10 * 60 * 1000;
  const log = deps.log ?? (() => {});

  const io = new Server(httpServer, {
    cors: { origin: deps.allowedOrigins, credentials: true },
    pingInterval: 15000,
    pingTimeout: 20000,
    maxHttpBufferSize: 64 * 1024,
    serveClient: false,
  });

  const rooms = new Map<string, RuntimeRoom>();
  const loading = new Map<string, Promise<RuntimeRoom | null>>();
  const globalOnline = new Map<string, Set<string>>(); // userId -> socket ids
  const friendCache = new Map<string, Set<string>>();

  const limits = {
    chat: new RateLimiter(5, 1), // 5 burst, 1 msg/sec sustained
    playback: new RateLimiter(10, 2),
    reaction: new RateLimiter(6, 2),
    moderation: new RateLimiter(10, 0.5),
    typing: new RateLimiter(6, 3),
    misc: new RateLimiter(20, 4),
  };

  // ------------------------------------------------------------------------
  // runtime room management
  // ------------------------------------------------------------------------
  async function loadRoom(roomId: string): Promise<RuntimeRoom | null> {
    const existing = rooms.get(roomId);
    if (existing) return existing;
    const pending = loading.get(roomId);
    if (pending) return pending;

    const p = (async () => {
      const record = await store.getRoom(roomId);
      if (!record) return null;
      const persisted = await store.getPlayback(roomId);
      const recs = await store.listMembers(roomId);
      const profiles = await store.getProfiles(recs.map((m) => m.userId));
      const byId = new Map(profiles.map((pr) => [pr.id, pr]));
      const members = new Map<string, RuntimeMember>();
      for (const rec of recs) {
        const profile = byId.get(rec.userId);
        if (profile) members.set(rec.userId, { rec, profile });
      }
      const pb = persisted ?? initialPlayback(now());
      // a persisted "playing" state is stale after a server restart: freeze at its derived position
      const frozen: PlaybackState = pb.isPlaying
        ? { ...pb, isPlaying: false, position: currentPosition(pb, now()), anchorMs: now(), version: pb.version + 1 }
        : pb;
      const rt: RuntimeRoom = {
        id: roomId,
        record,
        playback: frozen,
        members,
        sockets: new Map(),
        typing: new Set(),
        seen: new Set(),
        emptySince: null,
        persistTimer: null,
        dirty: false,
      };
      rooms.set(roomId, rt);
      return rt;
    })().finally(() => loading.delete(roomId));
    loading.set(roomId, p);
    return p;
  }

  function onlineUserIds(rt: RuntimeRoom): string[] {
    return [...rt.sockets.entries()].filter(([, s]) => s.size > 0).map(([u]) => u);
  }

  function memberViews(rt: RuntimeRoom): MemberView[] {
    return [...rt.members.values()]
      .map(({ rec, profile }) => ({
        userId: rec.userId,
        username: profile.username,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl,
        role: rec.role,
        muted: rec.muted,
        online: (rt.sockets.get(rec.userId)?.size ?? 0) > 0,
      }))
      .sort((a, b) => roleRank(a.role) - roleRank(b.role) || Number(b.online) - Number(a.online) || a.displayName.localeCompare(b.displayName));
  }

  const roleRank = (r: RoomRole) => (r === "host" ? 0 : r === "moderator" ? 1 : 2);

  function roomView(r: RoomRecord): RoomView {
    return {
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description,
      coverUrl: r.coverUrl,
      hostId: r.hostId,
      isPrivate: r.isPrivate,
      hasPassword: r.hasPassword,
      maxParticipants: r.maxParticipants,
      isLocked: r.isLocked,
      membersCanChat: r.membersCanChat,
      membersCanReact: r.membersCanReact,
      membersCanControlPlayback: r.membersCanControlPlayback,
    };
  }

  function snapshot(rt: RuntimeRoom, actionId?: string): PlaybackSnapshot {
    return { ...rt.playback, serverNow: now(), ...(actionId ? { actionId } : {}) };
  }

  function broadcastMembers(rt: RuntimeRoom) {
    io.to(roomChannel(rt.id)).emit(EV.members, memberViews(rt));
  }

  function schedulePersist(rt: RuntimeRoom, immediate = false) {
    rt.dirty = true;
    if (immediate) {
      void flush(rt);
      return;
    }
    if (rt.persistTimer) return;
    rt.persistTimer = setTimeout(() => {
      rt.persistTimer = null;
      void flush(rt);
    }, 1000);
  }

  async function flush(rt: RuntimeRoom) {
    if (rt.persistTimer) {
      clearTimeout(rt.persistTimer);
      rt.persistTimer = null;
    }
    if (!rt.dirty) return;
    rt.dirty = false;
    try {
      await store.savePlayback(rt.id, rt.playback);
    } catch (e) {
      rt.dirty = true;
      log("error", "savePlayback failed", e);
    }
  }

  function syncParticipantCount(rt: RuntimeRoom) {
    void store.setParticipantCount(rt.id, onlineUserIds(rt).length).catch((e) => log("warn", "participant count failed", e));
  }

  // ------------------------------------------------------------------------
  // global presence (friends see each other online)
  // ------------------------------------------------------------------------
  async function friendsOf(userId: string): Promise<Set<string>> {
    let f = friendCache.get(userId);
    if (!f) {
      f = new Set(await store.getFriendIds(userId));
      friendCache.set(userId, f);
    }
    return f;
  }

  async function announcePresence(userId: string, online: boolean) {
    const [self] = await store.getProfiles([userId]);
    if (self && !self.showOnline) return;
    const friends = await friendsOf(userId);
    for (const fid of friends) io.to(userChannel(fid)).emit(EV.presence, { userId, online });
  }

  // ------------------------------------------------------------------------
  // handler plumbing
  // ------------------------------------------------------------------------
  type Ctx = { socket: Socket; user: AuthUser };

  function on<S extends z.ZodTypeAny>(
    socket: Socket,
    event: string,
    schema: S,
    limiter: RateLimiter | null,
    fn: (data: z.infer<S>, ctx: Ctx) => Promise<Record<string, unknown> | void>,
  ) {
    socket.on(event, async (raw: unknown, ack?: (r: unknown) => void) => {
      const reply = typeof ack === "function" ? ack : () => {};
      const user = socket.data.user as AuthUser;
      const parsed = schema.safeParse(raw);
      if (!parsed.success) return reply({ ok: false, code: "BAD_REQUEST", message: "Invalid request." });
      if (limiter && !limiter.take(user.id)) {
        return reply({ ok: false, code: "RATE_LIMITED", message: "You're doing that too fast. Slow down a little." });
      }
      try {
        const res = await fn(parsed.data, { socket, user });
        reply({ ok: true, ...(res ?? {}) });
      } catch (e) {
        if (e instanceof RtError) return reply({ ok: false, code: e.code, message: e.message });
        log("error", `handler ${event} failed`, e);
        reply({ ok: false, code: "INTERNAL", message: "Something went wrong. Please try again." });
      }
    });
  }

  /** Resolve the runtime room + the caller's membership from SERVER state. */
  async function authorizeInRoom(ctx: Ctx, roomId: string): Promise<{ rt: RuntimeRoom; me: RuntimeMember }> {
    const rt = rooms.get(roomId) ?? (await loadRoom(roomId));
    if (!rt || rt.record.status === "ended") throw new RtError("ROOM_NOT_FOUND", "This room is no longer available.");
    const sockets = rt.sockets.get(ctx.user.id);
    if (!sockets || !sockets.has(ctx.socket.id)) throw new RtError("NOT_IN_ROOM", "Join the room first.");
    const me = rt.members.get(ctx.user.id);
    if (!me || me.rec.left || me.rec.banned) throw new RtError("NOT_MEMBER", "You are not a member of this room.");
    return { rt, me };
  }

  const settingsOf = (r: RoomRecord) => ({
    membersCanChat: r.membersCanChat,
    membersCanReact: r.membersCanReact,
    membersCanControlPlayback: r.membersCanControlPlayback,
  });

  function dedupe(rt: RuntimeRoom, userId: string, id: string): boolean {
    const key = `${userId}:${id}`;
    if (rt.seen.has(key)) return true;
    rt.seen.add(key);
    if (rt.seen.size > 1000) {
      const first = rt.seen.values().next().value;
      if (first) rt.seen.delete(first);
    }
    return false;
  }

  function detachSocket(rt: RuntimeRoom, userId: string, socketId: string) {
    const set = rt.sockets.get(userId);
    if (!set) return;
    set.delete(socketId);
    if (set.size === 0) {
      rt.sockets.delete(userId);
      if (rt.typing.delete(userId)) io.to(roomChannel(rt.id)).emit(EV.typing, { userId, typing: false });
    }
    if (onlineUserIds(rt).length === 0) rt.emptySince = now();
    broadcastMembers(rt);
    syncParticipantCount(rt);
  }

  async function removeUserFromRoomSockets(rt: RuntimeRoom, userId: string, event?: { name: string; payload: unknown }) {
    const ids = [...(rt.sockets.get(userId) ?? [])];
    for (const sid of ids) {
      const s = io.sockets.sockets.get(sid);
      if (!s) continue;
      if (event) s.emit(event.name, event.payload);
      s.leave(roomChannel(rt.id));
      (s.data.rooms as Set<string>).delete(rt.id);
    }
    rt.sockets.delete(userId);
    if (rt.typing.delete(userId)) io.to(roomChannel(rt.id)).emit(EV.typing, { userId, typing: false });
  }

  async function handleHostDeparture(rt: RuntimeRoom, hostId: string) {
    const candidates = [...rt.members.values()]
      .filter((m) => m.rec.userId !== hostId && !m.rec.left && !m.rec.banned)
      .sort((a, b) => {
        const onlineA = (rt.sockets.get(a.rec.userId)?.size ?? 0) > 0 ? 0 : 1;
        const onlineB = (rt.sockets.get(b.rec.userId)?.size ?? 0) > 0 ? 0 : 1;
        return onlineA - onlineB || roleRank(a.rec.role) - roleRank(b.rec.role) || a.rec.joinedAt.localeCompare(b.rec.joinedAt);
      });
    const successor = candidates.find((c) => (rt.sockets.get(c.rec.userId)?.size ?? 0) > 0);
    if (!successor) {
      await endRoom(rt, hostId, "The host left and nobody else was in the room.");
      return;
    }
    await store.transferHost(rt.id, hostId, successor.rec.userId);
    const oldHost = rt.members.get(hostId);
    if (oldHost) oldHost.rec.role = "moderator";
    successor.rec.role = "host";
    rt.record.hostId = successor.rec.userId;
    await store.logModeration({ roomId: rt.id, actorId: hostId, targetId: successor.rec.userId, action: "transfer_ownership", reason: "host left" });
    io.to(roomChannel(rt.id)).emit(EV.roomUpdated, roomView(rt.record));
    io.to(roomChannel(rt.id)).emit(EV.notice, { message: `${successor.profile.displayName} is now the host.` });
  }

  async function endRoom(rt: RuntimeRoom, actorId: string, reason?: string) {
    rt.record.status = "ended";
    await store.updateRoom(rt.id, { status: "ended" });
    await store.markMembersLeft(rt.id);
    await store.logModeration({ roomId: rt.id, actorId, action: "end_room", reason });
    await flush(rt);
    io.to(roomChannel(rt.id)).emit(EV.ended, { reason: reason ?? "The host ended this room." });
    io.in(roomChannel(rt.id)).socketsLeave(roomChannel(rt.id));
    rooms.delete(rt.id);
  }

  // ------------------------------------------------------------------------
  // auth middleware
  // ------------------------------------------------------------------------
  io.use(async (socket, next) => {
    try {
      const token = (socket.handshake.auth as { token?: string } | undefined)?.token;
      if (!token || typeof token !== "string") return next(new Error("UNAUTHORIZED"));
      const user = await deps.authenticate(token);
      if (!user) return next(new Error("UNAUTHORIZED"));
      socket.data.user = user;
      socket.data.rooms = new Set<string>();
      next();
    } catch (e) {
      log("warn", "auth failed", e);
      next(new Error("UNAUTHORIZED"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user as AuthUser;
    socket.join(userChannel(user.id));

    // global presence
    const set = globalOnline.get(user.id) ?? new Set<string>();
    const wasOffline = set.size === 0;
    set.add(socket.id);
    globalOnline.set(user.id, set);
    void (async () => {
      try {
        const friends = await friendsOf(user.id);
        const onlineFriends = [...friends].filter((f) => (globalOnline.get(f)?.size ?? 0) > 0);
        const profiles = await store.getProfiles(onlineFriends);
        socket.emit(EV.presenceInit, profiles.filter((p) => p.showOnline).map((p) => p.id));
        if (wasOffline) {
          await announcePresence(user.id, true);
          void store.touchLastSeen(user.id).catch(() => {});
        }
      } catch (e) {
        log("warn", "presence init failed", e);
      }
    })();

    // ---- time sync -----------------------------------------------------
    on(socket, EV.timePing, z.any(), limits.misc, async () => ({ serverNow: now() }));

    // ---- join ----------------------------------------------------------
    on(socket, EV.join, joinPayload, limits.misc, async ({ roomId }, ctx) => {
      const rt = await loadRoom(roomId);
      if (!rt || rt.record.status === "ended") throw new RtError("ROOM_NOT_FOUND", "This room doesn't exist or has ended.");

      const rec = await store.getMember(roomId, ctx.user.id);
      if (rec?.banned) throw new RtError("BANNED", "You were removed from this room.");
      if (!rec || rec.left) throw new RtError("NOT_MEMBER", "Join the room with its link or code first.");

      const alreadyOnline = (rt.sockets.get(ctx.user.id)?.size ?? 0) > 0;
      if (!alreadyOnline && onlineUserIds(rt).length >= rt.record.maxParticipants) {
        throw new RtError("ROOM_FULL", "This room is full.");
      }

      let profile = rt.members.get(ctx.user.id)?.profile;
      if (!profile) {
        const [p] = await store.getProfiles([ctx.user.id]);
        if (!p) throw new RtError("NO_PROFILE", "Your profile could not be found.");
        profile = p;
      }
      rt.members.set(ctx.user.id, { rec, profile });

      const sockets = rt.sockets.get(ctx.user.id) ?? new Set<string>();
      sockets.add(ctx.socket.id);
      rt.sockets.set(ctx.user.id, sockets);
      rt.emptySince = null;
      ctx.socket.join(roomChannel(roomId));
      (ctx.socket.data.rooms as Set<string>).add(roomId);

      const recent = await store.recentMessages(roomId, 60);
      const messages: ChatMessageView[] = recent.map((m) => ({ id: m.id, userId: m.userId, content: m.content, createdAt: m.createdAt }));
      // make sure authors of history are resolvable in the UI even if they left
      const missing = [...new Set(messages.map((m) => m.userId))].filter((id) => !rt.members.has(id));
      const extraProfiles = missing.length ? await store.getProfiles(missing) : [];

      broadcastMembers(rt);
      syncParticipantCount(rt);

      const snap: JoinSnapshot = {
        room: roomView(rt.record),
        you: { userId: ctx.user.id, role: rec.role, muted: rec.muted },
        members: [
          ...memberViews(rt),
          ...extraProfiles.map<MemberView>((p) => ({
            userId: p.id,
            username: p.username,
            displayName: p.displayName,
            avatarUrl: p.avatarUrl,
            role: "member",
            muted: false,
            online: false,
          })),
        ],
        playback: snapshot(rt),
        messages,
        serverNow: now(),
      };
      return { snapshot: snap };
    });

    // ---- leave ---------------------------------------------------------
    on(socket, EV.leave, roomOnlyPayload, limits.misc, async ({ roomId }, ctx) => {
      const rt = rooms.get(roomId);
      if (!rt) return;
      const me = rt.members.get(ctx.user.id);
      if (!me) return;
      const wasHost = me.rec.role === "host";
      // explicit leave: drop all this user's sockets from the room
      await removeUserFromRoomSockets(rt, ctx.user.id);
      me.rec.left = true;
      await store.updateMember(roomId, ctx.user.id, { left: true });
      void store.touchHistory(ctx.user.id, roomId, { left: true, videoTitle: rt.playback.videoTitle }).catch(() => {});
      rt.members.delete(ctx.user.id);
      if (wasHost) await handleHostDeparture(rt, ctx.user.id);
      if (rooms.has(rt.id)) {
        broadcastMembers(rt);
        syncParticipantCount(rt);
        if (onlineUserIds(rt).length === 0) rt.emptySince = now();
      }
    });

    // ---- playback ------------------------------------------------------
    on(socket, EV.control, controlPayload, limits.playback, async ({ roomId, actionId, action }, ctx) => {
      const { rt, me } = await authorizeInRoom(ctx, roomId);
      if (!can(me.rec.role, "playback.control", settingsOf(rt.record))) {
        throw new RtError("FORBIDDEN", "Only the host can control playback in this room.");
      }
      if (dedupe(rt, ctx.user.id, actionId)) return { duplicate: true };
      const res = applyControl(rt.playback, action, now(), ctx.user.id);
      if (!res.ok) throw new RtError(res.code, res.message);
      rt.playback = res.state;
      schedulePersist(rt);
      io.to(roomChannel(rt.id)).emit(EV.playbackState, snapshot(rt, actionId));
      return { version: rt.playback.version };
    });

    on(socket, EV.setVideo, setVideoPayload, limits.playback, async (p, ctx) => {
      const { rt, me } = await authorizeInRoom(ctx, p.roomId);
      if (!can(me.rec.role, "video.change", settingsOf(rt.record))) {
        throw new RtError("FORBIDDEN", "Only the host can change the video in this room.");
      }
      if (dedupe(rt, ctx.user.id, p.actionId)) return { duplicate: true };

      let video: { source: "youtube" | "direct" | "upload"; url: string; videoId?: string | null };
      if (p.kind === "upload") {
        if (!p.uploadPath || !isValidUploadPath(p.uploadPath, ctx.user.id)) {
          throw new RtError("INVALID_UPLOAD", "That uploaded file isn't valid.");
        }
        if (!(await store.mediaExists(p.uploadPath))) throw new RtError("UPLOAD_MISSING", "The uploaded file could not be found.");
        video = { source: "upload", url: p.uploadPath };
      } else {
        const parsed = parseVideoUrl(p.url ?? "");
        if (!parsed.ok) throw new RtError(parsed.code, parsed.message);
        video = parsed.source === "youtube" ? { source: "youtube", url: parsed.url, videoId: parsed.videoId } : { source: "direct", url: parsed.url };
      }
      let title = p.title ? sanitizeText(p.title, 200) : null;
      if (!title && video.source === "youtube" && video.videoId && deps.resolveYouTubeTitle) {
        title = await deps.resolveYouTubeTitle(video.videoId).catch(() => null);
        if (title) title = sanitizeText(title, 200);
      }
      rt.playback = applyVideoChange(rt.playback, { ...video, title }, now(), ctx.user.id);
      schedulePersist(rt, true);
      void store.logModeration({ roomId: rt.id, actorId: ctx.user.id, action: "change_video", metadata: { source: video.source } }).catch(() => {});
      io.to(roomChannel(rt.id)).emit(EV.playbackState, snapshot(rt, p.actionId));
      return { version: rt.playback.version };
    });

    on(socket, EV.syncRequest, roomOnlyPayload, limits.misc, async ({ roomId }, ctx) => {
      const { rt } = await authorizeInRoom(ctx, roomId);
      return { playback: snapshot(rt) };
    });

    on(socket, EV.mediaUrl, roomOnlyPayload, limits.misc, async ({ roomId }, ctx) => {
      const { rt } = await authorizeInRoom(ctx, roomId);
      if (rt.playback.videoSource !== "upload" || !rt.playback.videoUrl) throw new RtError("NO_UPLOAD", "The current video is not an upload.");
      const url = await store.signMedia(rt.playback.videoUrl, 60 * 60 * 3);
      if (!url) throw new RtError("UPLOAD_MISSING", "The uploaded file is unavailable.");
      return { url };
    });

    // ---- chat ----------------------------------------------------------
    on(socket, EV.chatSend, chatSendPayload, limits.chat, async ({ roomId, clientId, content }, ctx) => {
      const { rt, me } = await authorizeInRoom(ctx, roomId);
      if (!can(me.rec.role, "chat.send", settingsOf(rt.record), { muted: me.rec.muted })) {
        throw new RtError("FORBIDDEN", me.rec.muted ? "You've been muted in this room." : "Chat is disabled for members in this room.");
      }
      const text = sanitizeText(content, 1000);
      if (!text) throw new RtError("EMPTY", "Message is empty.");
      if (dedupe(rt, ctx.user.id, clientId)) return { duplicate: true };
      const stored = await store.insertMessage(roomId, ctx.user.id, text);
      const view: ChatMessageView & { clientId: string } = {
        id: stored.id,
        userId: stored.userId,
        content: stored.content,
        createdAt: stored.createdAt,
        clientId,
      };
      if (rt.typing.delete(ctx.user.id)) io.to(roomChannel(rt.id)).emit(EV.typing, { userId: ctx.user.id, typing: false });
      io.to(roomChannel(rt.id)).emit(EV.chatMessage, view);
      return { id: stored.id };
    });

    on(socket, EV.chatDelete, chatDeletePayload, limits.moderation, async ({ roomId, messageId }, ctx) => {
      const { rt, me } = await authorizeInRoom(ctx, roomId);
      const msg = await store.getMessage(roomId, messageId);
      if (!msg) throw new RtError("NOT_FOUND", "Message not found.");
      const own = msg.userId === ctx.user.id;
      if (!own) {
        if (!can(me.rec.role, "chat.delete.any", settingsOf(rt.record))) throw new RtError("FORBIDDEN", "You can't delete this message.");
        const author = rt.members.get(msg.userId);
        // moderators may not delete the host's (or other moderators') messages
        if (author && !canActOnMember(me.rec.role, author.rec.role, false)) throw new RtError("FORBIDDEN", "You can't delete this message.");
      }
      await store.softDeleteMessage(roomId, messageId, ctx.user.id);
      if (!own) await store.logModeration({ roomId, actorId: ctx.user.id, targetId: msg.userId, action: "delete_message" });
      io.to(roomChannel(rt.id)).emit(EV.chatDeleted, { messageId });
    });

    on(socket, EV.chatTyping, typingPayload, limits.typing, async ({ roomId, typing }, ctx) => {
      const { rt, me } = await authorizeInRoom(ctx, roomId);
      if (!can(me.rec.role, "chat.send", settingsOf(rt.record), { muted: me.rec.muted })) return;
      const changed = typing ? !rt.typing.has(ctx.user.id) : rt.typing.has(ctx.user.id);
      if (typing) rt.typing.add(ctx.user.id);
      else rt.typing.delete(ctx.user.id);
      if (changed) ctx.socket.to(roomChannel(rt.id)).emit(EV.typing, { userId: ctx.user.id, typing });
    });

    on(socket, EV.react, reactionPayload, limits.reaction, async ({ roomId, emoji }, ctx) => {
      const { rt, me } = await authorizeInRoom(ctx, roomId);
      if (!(REACTION_EMOJIS as readonly string[]).includes(emoji)) throw new RtError("BAD_EMOJI", "That reaction isn't available.");
      if (!can(me.rec.role, "react", settingsOf(rt.record), { muted: me.rec.muted })) throw new RtError("FORBIDDEN", "Reactions are disabled for you.");
      io.to(roomChannel(rt.id)).emit(EV.reaction, { id: `${now()}-${Math.random().toString(36).slice(2, 8)}`, userId: ctx.user.id, emoji });
    });

    // ---- moderation ----------------------------------------------------
    on(socket, EV.memberRemove, memberTargetPayload, limits.moderation, async ({ roomId, userId }, ctx) => {
      const { rt, me } = await authorizeInRoom(ctx, roomId);
      if (!can(me.rec.role, "member.remove", settingsOf(rt.record))) throw new RtError("FORBIDDEN", "You can't remove participants.");
      const target = rt.members.get(userId);
      if (!target) throw new RtError("NOT_FOUND", "That participant isn't in the room.");
      if (!canActOnMember(me.rec.role, target.rec.role, userId === ctx.user.id)) throw new RtError("FORBIDDEN", "You can't remove this participant.");
      await store.updateMember(roomId, userId, { left: true, banned: true });
      await store.logModeration({ roomId, actorId: ctx.user.id, targetId: userId, action: "remove_member" });
      void store.touchHistory(userId, roomId, { left: true }).catch(() => {});
      await removeUserFromRoomSockets(rt, userId, { name: EV.removed, payload: { reason: "You were removed from the room by a host or moderator." } });
      rt.members.delete(userId);
      void deps.voice?.removeParticipant(roomId, userId).catch(() => {});
      broadcastMembers(rt);
      syncParticipantCount(rt);
    });

    on(socket, EV.memberMute, memberMutePayload, limits.moderation, async ({ roomId, userId, muted }, ctx) => {
      const { rt, me } = await authorizeInRoom(ctx, roomId);
      if (!can(me.rec.role, "member.mute", settingsOf(rt.record))) throw new RtError("FORBIDDEN", "You can't mute participants.");
      const target = rt.members.get(userId);
      if (!target) throw new RtError("NOT_FOUND", "That participant isn't in the room.");
      if (!canActOnMember(me.rec.role, target.rec.role, userId === ctx.user.id)) throw new RtError("FORBIDDEN", "You can't mute this participant.");
      target.rec.muted = muted;
      await store.updateMember(roomId, userId, { muted });
      await store.logModeration({ roomId, actorId: ctx.user.id, targetId: userId, action: muted ? "mute_member" : "unmute_member" });
      if (muted) void deps.voice?.muteParticipant(roomId, userId).catch(() => {});
      for (const sid of rt.sockets.get(userId) ?? []) io.to(sid).emit(EV.notice, { message: muted ? "You were muted by a moderator." : "You can talk again." });
      broadcastMembers(rt);
    });

    on(socket, EV.memberRole, memberRolePayload, limits.moderation, async ({ roomId, userId, role }, ctx) => {
      const { rt, me } = await authorizeInRoom(ctx, roomId);
      if (!can(me.rec.role, "member.promote", settingsOf(rt.record))) throw new RtError("FORBIDDEN", "Only the host can change roles.");
      const target = rt.members.get(userId);
      if (!target) throw new RtError("NOT_FOUND", "That participant isn't in the room.");
      if (!canActOnMember(me.rec.role, target.rec.role, userId === ctx.user.id)) throw new RtError("FORBIDDEN", "You can't change this participant's role.");
      target.rec.role = role;
      await store.updateMember(roomId, userId, { role });
      await store.logModeration({ roomId, actorId: ctx.user.id, targetId: userId, action: role === "moderator" ? "promote_moderator" : "demote_moderator" });
      broadcastMembers(rt);
    });

    on(socket, EV.roomTransfer, memberTargetPayload, limits.moderation, async ({ roomId, userId }, ctx) => {
      const { rt, me } = await authorizeInRoom(ctx, roomId);
      if (!can(me.rec.role, "room.transfer", settingsOf(rt.record))) throw new RtError("FORBIDDEN", "Only the host can transfer ownership.");
      const target = rt.members.get(userId);
      if (!target || userId === ctx.user.id) throw new RtError("NOT_FOUND", "Pick another participant.");
      await store.transferHost(roomId, ctx.user.id, userId);
      me.rec.role = "moderator";
      target.rec.role = "host";
      rt.record.hostId = userId;
      await store.logModeration({ roomId, actorId: ctx.user.id, targetId: userId, action: "transfer_ownership" });
      broadcastMembers(rt);
      io.to(roomChannel(rt.id)).emit(EV.roomUpdated, roomView(rt.record));
      io.to(roomChannel(rt.id)).emit(EV.notice, { message: `${target.profile.displayName} is now the host.` });
    });

    on(socket, EV.roomLock, lockPayload, limits.moderation, async ({ roomId, locked }, ctx) => {
      const { rt, me } = await authorizeInRoom(ctx, roomId);
      if (!can(me.rec.role, "room.lock", settingsOf(rt.record))) throw new RtError("FORBIDDEN", "Only the host can lock the room.");
      rt.record.isLocked = locked;
      await store.updateRoom(roomId, { isLocked: locked });
      await store.logModeration({ roomId, actorId: ctx.user.id, action: locked ? "lock_room" : "unlock_room" });
      io.to(roomChannel(rt.id)).emit(EV.roomUpdated, roomView(rt.record));
    });

    on(socket, EV.roomUpdate, roomUpdatePayload, limits.moderation, async ({ roomId, patch }, ctx) => {
      const { rt, me } = await authorizeInRoom(ctx, roomId);
      if (!can(me.rec.role, "room.update", settingsOf(rt.record))) throw new RtError("FORBIDDEN", "Only the host can change room settings.");
      if (patch.maxParticipants !== undefined && patch.maxParticipants < onlineUserIds(rt).length) {
        throw new RtError("TOO_SMALL", "There are more people in the room than that limit.");
      }
      Object.assign(rt.record, patch);
      await store.updateRoom(roomId, patch);
      await store.logModeration({ roomId, actorId: ctx.user.id, action: "update_settings", metadata: patch });
      io.to(roomChannel(rt.id)).emit(EV.roomUpdated, roomView(rt.record));
    });

    on(socket, EV.roomEnd, roomOnlyPayload, limits.moderation, async ({ roomId }, ctx) => {
      const { rt, me } = await authorizeInRoom(ctx, roomId);
      if (!can(me.rec.role, "room.end", settingsOf(rt.record))) throw new RtError("FORBIDDEN", "Only the host can end the room.");
      await endRoom(rt, ctx.user.id);
    });

    // ---- disconnect ----------------------------------------------------
    socket.on("disconnect", () => {
      for (const roomId of socket.data.rooms as Set<string>) {
        const rt = rooms.get(roomId);
        if (rt) detachSocket(rt, user.id, socket.id);
      }
      const g = globalOnline.get(user.id);
      if (g) {
        g.delete(socket.id);
        if (g.size === 0) {
          globalOnline.delete(user.id);
          friendCache.delete(user.id);
          void announcePresence(user.id, false).catch(() => {});
          void store.touchLastSeen(user.id).catch(() => {});
        }
      }
    });
  });

  // ------------------------------------------------------------------------
  // periodic jobs: heartbeat (drift correction) + room cleanup
  // ------------------------------------------------------------------------
  const heartbeat = setInterval(() => {
    for (const rt of rooms.values()) {
      if (onlineUserIds(rt).length === 0) continue;
      io.to(roomChannel(rt.id)).emit(EV.playbackHeartbeat, snapshot(rt));
    }
  }, heartbeatMs);

  const cleanup = setInterval(() => {
    const t = now();
    for (const rt of [...rooms.values()]) {
      if (onlineUserIds(rt).length > 0 || rt.emptySince === null) continue;
      if (t - rt.emptySince < emptyTtl) continue;
      void (async () => {
        await flush(rt);
        // Everyone is gone: release non-host seats so abandoned rooms don't stay "full".
        await store.markMembersLeft(rt.id, rt.record.hostId).catch(() => {});
        await store.setParticipantCount(rt.id, 0).catch(() => {});
        rooms.delete(rt.id);
      })();
    }
    for (const l of Object.values(limits)) l.prune();
    void store.endIdleRooms(24 * 60 * 60 * 1000).catch(() => {});
  }, Math.min(60_000, emptyTtl));

  heartbeat.unref?.();
  cleanup.unref?.();

  return {
    io,
    runtimeRoom: (id) => rooms.get(id),
    close: async () => {
      clearInterval(heartbeat);
      clearInterval(cleanup);
      for (const rt of rooms.values()) await flush(rt);
      await new Promise<void>((resolve) => io.close(() => resolve()));
    },
  };
}
