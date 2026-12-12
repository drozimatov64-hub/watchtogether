import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { io as connect, type Socket } from "socket.io-client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createRealtime, type RealtimeHandle } from "@/server/realtime";
import { MemoryStore } from "@/server/memoryStore";
import { EV, type JoinSnapshot, type PlaybackSnapshot } from "@/lib/shared/protocol";

const ROOM = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ids = {
  host: "00000000-0000-4000-8000-000000000001",
  mod: "00000000-0000-4000-8000-000000000002",
  alice: "00000000-0000-4000-8000-000000000003",
  bob: "00000000-0000-4000-8000-000000000004",
  carol: "00000000-0000-4000-8000-000000000005",
  stranger: "00000000-0000-4000-8000-000000000006",
};
const YT = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";

type Ack = { ok: boolean; code?: string; message?: string; [k: string]: any };

let httpServer: HttpServer;
let rt: RealtimeHandle;
let store: MemoryStore;
let url: string;
let clock = 1_700_000_000_000;
const sockets: Socket[] = [];
let actionCounter = 0;

function client(userId: string, token = `tok-${userId}`): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const s = connect(url, { auth: { token }, transports: ["websocket"], reconnection: false, forceNew: true });
    sockets.push(s);
    s.on("connect", () => resolve(s));
    s.on("connect_error", (e) => reject(e));
  });
}

const call = (s: Socket, event: string, payload?: unknown): Promise<Ack> => new Promise((resolve) => s.emit(event, payload, resolve));
const nextEvent = <T = any>(s: Socket, event: string, timeoutMs = 2000): Promise<T> =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), timeoutMs);
    s.once(event, (d: T) => {
      clearTimeout(t);
      resolve(d);
    });
  });
const act = () => `act-${++actionCounter}`;

async function join(userId: string): Promise<{ s: Socket; snap: JoinSnapshot }> {
  const s = await client(userId);
  const res = await call(s, EV.join, { roomId: ROOM });
  if (!res.ok) throw new Error(`join failed for ${userId}: ${res.code}`);
  return { s, snap: res.snapshot as JoinSnapshot };
}

const control = (s: Socket, action: any) => call(s, EV.control, { roomId: ROOM, actionId: act(), action });
const setVideo = (s: Socket, url = YT) => call(s, EV.setVideo, { roomId: ROOM, actionId: act(), kind: "url", url });

beforeEach(async () => {
  store = new MemoryStore();
  for (const [name, id] of Object.entries(ids)) store.addProfile(id, name);
  store.addRoom({ id: ROOM, hostId: ids.host, maxParticipants: 6 });
  store.addMember(ROOM, ids.mod, "moderator");
  store.addMember(ROOM, ids.alice);
  store.addMember(ROOM, ids.bob);
  store.addMember(ROOM, ids.carol);
  store.makeFriends(ids.host, ids.alice);

  httpServer = createServer();
  rt = createRealtime(httpServer, {
    store,
    allowedOrigins: "*",
    now: () => clock,
    heartbeatMs: 80,
    emptyRoomTtlMs: 60_000,
    authenticate: async (token) => (token.startsWith("tok-") ? { id: token.slice(4) } : null),
  });
  await new Promise<void>((r) => httpServer.listen(0, r));
  url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
});

afterEach(async () => {
  for (const s of sockets.splice(0)) s.disconnect();
  await rt.close();
  await new Promise<void>((r) => httpServer.close(() => r()));
});

describe("authentication and membership", () => {
  it("rejects connections without a valid token", async () => {
    await expect(client(ids.host, "bad-token")).rejects.toThrow(/UNAUTHORIZED/);
  });

  it("rejects users who are not members of the room", async () => {
    const s = await client(ids.stranger);
    const res = await call(s, EV.join, { roomId: ROOM });
    expect(res).toMatchObject({ ok: false, code: "NOT_MEMBER" });
  });

  it("rejects banned users and users who left", async () => {
    store.addMember(ROOM, ids.stranger);
    await store.updateMember(ROOM, ids.stranger, { banned: true });
    let s = await client(ids.stranger);
    expect(await call(s, EV.join, { roomId: ROOM })).toMatchObject({ ok: false, code: "BANNED" });
    await store.updateMember(ROOM, ids.stranger, { banned: false, left: true });
    s = await client(ids.stranger);
    expect(await call(s, EV.join, { roomId: ROOM })).toMatchObject({ ok: false, code: "NOT_MEMBER" });
  });

  it("rejects malformed payloads", async () => {
    const s = await client(ids.host);
    expect(await call(s, EV.join, { roomId: "not-a-uuid" })).toMatchObject({ ok: false, code: "BAD_REQUEST" });
    expect(await call(s, EV.join, undefined)).toMatchObject({ ok: false, code: "BAD_REQUEST" });
  });

  it("does not allow privileged events before joining the room", async () => {
    const s = await client(ids.host);
    const res = await control(s, { type: "play" });
    expect(res).toMatchObject({ ok: false, code: "NOT_IN_ROOM" });
  });

  it("enforces the participant limit", async () => {
    store.rooms.get(ROOM)!.maxParticipants = 2;
    await join(ids.host);
    await join(ids.alice);
    const s = await client(ids.bob);
    expect(await call(s, EV.join, { roomId: ROOM })).toMatchObject({ ok: false, code: "ROOM_FULL" });
  });

  it("returns the server-derived role, never a client-provided one", async () => {
    const { snap } = await join(ids.alice);
    expect(snap.you.role).toBe("member");
    const host = await join(ids.host);
    expect(host.snap.you.role).toBe("host");
  });
});

describe("synchronized playback", () => {
  it("host controls propagate to every participant with consistent versions", async () => {
    const host = await join(ids.host);
    const guests = await Promise.all([ids.alice, ids.bob, ids.carol].map(join));

    const videoSet = guests.map((g) => nextEvent<PlaybackSnapshot>(g.s, EV.playbackState));
    expect((await setVideo(host.s)).ok).toBe(true);
    for (const st of await Promise.all(videoSet)) expect(st.videoSource).toBe("youtube");
    clock += 1000;
    const waits = guests.map((g) => nextEvent<PlaybackSnapshot>(g.s, EV.playbackState));
    expect((await control(host.s, { type: "play", position: 12 })).ok).toBe(true);
    const states = await Promise.all(waits);
    for (const st of states) {
      expect(st.isPlaying).toBe(true);
      expect(st.position).toBe(12);
      expect(st.videoSource).toBe("youtube");
    }
    expect(new Set(states.map((s) => s.version)).size).toBe(1);

    const seekWaits = guests.map((g) => nextEvent<PlaybackSnapshot>(g.s, EV.playbackState));
    await control(host.s, { type: "seek", position: 300 });
    for (const st of await Promise.all(seekWaits)) expect(st.position).toBe(300);

    const pauseWaits = guests.map((g) => nextEvent<PlaybackSnapshot>(g.s, EV.playbackState));
    clock += 5000;
    await control(host.s, { type: "pause" });
    for (const st of await Promise.all(pauseWaits)) {
      expect(st.isPlaying).toBe(false);
      expect(st.position).toBeCloseTo(305, 5);
    }
  });

  it("regular members cannot control playback or change the video by default", async () => {
    const host = await join(ids.host);
    const alice = await join(ids.alice);
    await setVideo(host.s);
    expect(await control(alice.s, { type: "play" })).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(await setVideo(alice.s, "https://www.youtube.com/watch?v=aaaaaaaaaaa")).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(rt.runtimeRoom(ROOM)!.playback.isPlaying).toBe(false);
  });

  it("members can control playback when the host enables it (room permission)", async () => {
    const host = await join(ids.host);
    const alice = await join(ids.alice);
    await setVideo(host.s);
    await call(host.s, EV.roomUpdate, { roomId: ROOM, patch: { membersCanControlPlayback: true } });
    expect((await control(alice.s, { type: "play", position: 3 })).ok).toBe(true);
  });

  it("newly joined users receive the current derived position", async () => {
    const host = await join(ids.host);
    await setVideo(host.s);
    await control(host.s, { type: "play", position: 100 });
    clock += 30_000; // 30 s elapse while playing
    const late = await join(ids.alice);
    expect(late.snap.playback.isPlaying).toBe(true);
    // snapshot carries anchor + serverNow so the client can derive 130 s
    const derived = late.snap.playback.position + (late.snap.playback.serverNow - late.snap.playback.anchorMs) / 1000;
    expect(derived).toBeCloseTo(130, 3);
  });

  it("reconnecting users recover the latest room state", async () => {
    const host = await join(ids.host);
    const alice = await join(ids.alice);
    await setVideo(host.s);
    alice.s.disconnect();
    await control(host.s, { type: "seek", position: 777 });
    await control(host.s, { type: "pause" });
    const back = await join(ids.alice);
    expect(back.snap.playback.position).toBe(777);
    expect(back.snap.playback.isPlaying).toBe(false);
    expect(back.snap.playback.version).toBe(rt.runtimeRoom(ROOM)!.playback.version);
  });

  it("ignores duplicate actions (same actionId) so retries never double-apply", async () => {
    const host = await join(ids.host);
    await setVideo(host.s);
    const payload = { roomId: ROOM, actionId: "same-id", action: { type: "seek", position: 50 } };
    const first = await call(host.s, EV.control, payload);
    const v = rt.runtimeRoom(ROOM)!.playback.version;
    const second = await call(host.s, EV.control, payload);
    expect(first.ok && !first.duplicate).toBe(true);
    expect(second).toMatchObject({ ok: true, duplicate: true });
    expect(rt.runtimeRoom(ROOM)!.playback.version).toBe(v);
  });

  it("rejects invalid positions and rates", async () => {
    const host = await join(ids.host);
    await setVideo(host.s);
    expect((await control(host.s, { type: "seek", position: -5 })).ok).toBe(false);
    expect((await control(host.s, { type: "rate", rate: 50 })).ok).toBe(false);
  });

  it("refuses unsupported and dangerous video sources with a clear message", async () => {
    const host = await join(ids.host);
    for (const [u, code] of [
      ["https://www.netflix.com/watch/1", "PROTECTED_SERVICE"],
      ["javascript:alert(1)", "UNSAFE_PROTOCOL"],
      ["https://example.com/page.html", "UNSUPPORTED_FORMAT"],
      ["https://127.0.0.1/a.mp4", "PRIVATE_ADDRESS"],
    ] as const) {
      const r = await setVideo(host.s, u);
      expect(r).toMatchObject({ ok: false, code });
      expect(r.message).toBeTruthy();
    }
  });

  it("only accepts uploads from the caller's own folder that actually exist", async () => {
    const host = await join(ids.host);
    const own = `${ids.host}/movie.mp4`;
    const foreign = `${ids.alice}/movie.mp4`;
    store.media.add(own);
    store.media.add(foreign);
    const bad = await call(host.s, EV.setVideo, { roomId: ROOM, actionId: act(), kind: "upload", uploadPath: foreign });
    expect(bad).toMatchObject({ ok: false, code: "INVALID_UPLOAD" });
    const missing = await call(host.s, EV.setVideo, { roomId: ROOM, actionId: act(), kind: "upload", uploadPath: `${ids.host}/nope.mp4` });
    expect(missing).toMatchObject({ ok: false, code: "UPLOAD_MISSING" });
    const good = await call(host.s, EV.setVideo, { roomId: ROOM, actionId: act(), kind: "upload", uploadPath: own });
    expect(good.ok).toBe(true);
    const alice = await join(ids.alice);
    const signed = await call(alice.s, EV.mediaUrl, { roomId: ROOM });
    expect(signed.ok && String(signed.url)).toContain("signed.example");
  });

  it("emits periodic heartbeats for drift correction", async () => {
    const host = await join(ids.host);
    await setVideo(host.s);
    const hb = await nextEvent<PlaybackSnapshot>(host.s, EV.playbackHeartbeat, 1500);
    expect(hb.videoSource).toBe("youtube");
    expect(hb.serverNow).toBeGreaterThan(0);
  });

  it("persists playback state for recovery after restarts", async () => {
    const host = await join(ids.host);
    await setVideo(host.s);
    await control(host.s, { type: "seek", position: 42 });
    await rt.close();
    const saved = await store.getPlayback(ROOM);
    expect(saved?.position).toBe(42);
    expect(saved?.videoSource).toBe("youtube");
    // recreate server on same store; room should load persisted state
    httpServer = createServer();
    rt = createRealtime(httpServer, { store, allowedOrigins: "*", now: () => clock, authenticate: async (t) => ({ id: t.slice(4) }) });
    await new Promise<void>((r) => httpServer.listen(0, r));
    url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
    const again = await join(ids.alice);
    expect(again.snap.playback.position).toBe(42);
  });
});

describe("chat", () => {
  it("broadcasts messages to everyone and persists them", async () => {
    const alice = await join(ids.alice);
    const bob = await join(ids.bob);
    const got = nextEvent(bob.s, EV.chatMessage);
    const res = await call(alice.s, EV.chatSend, { roomId: ROOM, clientId: "c1", content: "  hello <b>world</b>  " });
    expect(res.ok).toBe(true);
    const msg = await got;
    expect(msg).toMatchObject({ userId: ids.alice, content: "hello <b>world</b>", clientId: "c1" });
    expect(store.messages).toHaveLength(1);
    const late = await join(ids.carol);
    expect(late.snap.messages.map((m) => m.content)).toEqual(["hello <b>world</b>"]);
  });

  it("dedupes retried messages with the same clientId", async () => {
    const alice = await join(ids.alice);
    await call(alice.s, EV.chatSend, { roomId: ROOM, clientId: "dup", content: "once" });
    const second = await call(alice.s, EV.chatSend, { roomId: ROOM, clientId: "dup", content: "once" });
    expect(second.duplicate).toBe(true);
    expect(store.messages).toHaveLength(1);
  });

  it("rate limits spam", async () => {
    const alice = await join(ids.alice);
    const results: string[] = [];
    for (let i = 0; i < 12; i++) {
      const r = await call(alice.s, EV.chatSend, { roomId: ROOM, clientId: `m${i}`, content: `spam ${i}` });
      results.push(r.ok ? "ok" : (r.code as string));
    }
    expect(results).toContain("RATE_LIMITED");
    expect(results.filter((r) => r === "ok").length).toBeLessThan(12);
  });

  it("rejects empty messages and honours room chat permission and mutes", async () => {
    const host = await join(ids.host);
    const alice = await join(ids.alice);
    expect(await call(alice.s, EV.chatSend, { roomId: ROOM, clientId: "e", content: "   " })).toMatchObject({ ok: false, code: "EMPTY" });
    await call(host.s, EV.memberMute, { roomId: ROOM, userId: ids.alice, muted: true });
    expect(await call(alice.s, EV.chatSend, { roomId: ROOM, clientId: "m", content: "hi" })).toMatchObject({ ok: false, code: "FORBIDDEN" });
    await call(host.s, EV.memberMute, { roomId: ROOM, userId: ids.alice, muted: false });
    await call(host.s, EV.roomUpdate, { roomId: ROOM, patch: { membersCanChat: false } });
    expect(await call(alice.s, EV.chatSend, { roomId: ROOM, clientId: "n", content: "hi" })).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect((await call(host.s, EV.chatSend, { roomId: ROOM, clientId: "h", content: "host can talk" })).ok).toBe(true);
  });

  it("authors delete their own messages; moderators delete members' but not the host's", async () => {
    const host = await join(ids.host);
    const mod = await join(ids.mod);
    const alice = await join(ids.alice);
    const bob = await join(ids.bob);
    const a = await call(alice.s, EV.chatSend, { roomId: ROOM, clientId: "a", content: "from alice" });
    const h = await call(host.s, EV.chatSend, { roomId: ROOM, clientId: "h", content: "from host" });
    expect(await call(bob.s, EV.chatDelete, { roomId: ROOM, messageId: a.id })).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(await call(mod.s, EV.chatDelete, { roomId: ROOM, messageId: h.id })).toMatchObject({ ok: false, code: "FORBIDDEN" });
    const gone = nextEvent(bob.s, EV.chatDeleted);
    expect((await call(mod.s, EV.chatDelete, { roomId: ROOM, messageId: a.id })).ok).toBe(true);
    expect(await gone).toMatchObject({ messageId: a.id });
    expect(store.moderation.some((m) => m.action === "delete_message" && m.actorId === ids.mod)).toBe(true);
    expect((await call(host.s, EV.chatDelete, { roomId: ROOM, messageId: h.id })).ok).toBe(true);
  });

  it("broadcasts typing indicators to others only", async () => {
    const alice = await join(ids.alice);
    const bob = await join(ids.bob);
    const seen = nextEvent(bob.s, EV.typing);
    await call(alice.s, EV.chatTyping, { roomId: ROOM, typing: true });
    expect(await seen).toEqual({ userId: ids.alice, typing: true });
  });

  it("only allows the whitelisted reactions", async () => {
    const alice = await join(ids.alice);
    const bob = await join(ids.bob);
    const r = nextEvent(bob.s, EV.reaction);
    expect((await call(alice.s, EV.react, { roomId: ROOM, emoji: "🔥" })).ok).toBe(true);
    expect(await r).toMatchObject({ userId: ids.alice, emoji: "🔥" });
    expect(await call(alice.s, EV.react, { roomId: ROOM, emoji: "💣" })).toMatchObject({ ok: false, code: "BAD_EMOJI" });
  });
});

describe("room management and moderation", () => {
  it("moderators can remove members, who are then blocked from rejoining", async () => {
    const mod = await join(ids.mod);
    const alice = await join(ids.alice);
    const removed = nextEvent(alice.s, EV.removed);
    expect((await call(mod.s, EV.memberRemove, { roomId: ROOM, userId: ids.alice })).ok).toBe(true);
    expect(await removed).toHaveProperty("reason");
    const s = await client(ids.alice);
    expect(await call(s, EV.join, { roomId: ROOM })).toMatchObject({ ok: false, code: "BANNED" });
    expect(store.moderation.some((m) => m.action === "remove_member" && m.targetId === ids.alice)).toBe(true);
  });

  it("members cannot remove anyone; moderators cannot remove the host or other moderators", async () => {
    const host = await join(ids.host);
    const mod = await join(ids.mod);
    const alice = await join(ids.alice);
    expect(await call(alice.s, EV.memberRemove, { roomId: ROOM, userId: ids.bob })).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(await call(mod.s, EV.memberRemove, { roomId: ROOM, userId: ids.host })).toMatchObject({ ok: false, code: "FORBIDDEN" });
    await call(host.s, EV.memberRole, { roomId: ROOM, userId: ids.bob, role: "moderator" });
    expect(await call(mod.s, EV.memberRemove, { roomId: ROOM, userId: ids.bob })).toMatchObject({ ok: false, code: "FORBIDDEN" });
  });

  it("only the host can promote, lock, update settings, transfer or end", async () => {
    const mod = await join(ids.mod);
    const alice = await join(ids.alice);
    for (const s of [mod.s, alice.s]) {
      expect(await call(s, EV.memberRole, { roomId: ROOM, userId: ids.bob, role: "moderator" })).toMatchObject({ ok: false, code: "FORBIDDEN" });
      expect(await call(s, EV.roomLock, { roomId: ROOM, locked: true })).toMatchObject({ ok: false, code: "FORBIDDEN" });
      expect(await call(s, EV.roomUpdate, { roomId: ROOM, patch: { name: "hax" } })).toMatchObject({ ok: false, code: "FORBIDDEN" });
      expect(await call(s, EV.roomTransfer, { roomId: ROOM, userId: ids.alice })).toMatchObject({ ok: false, code: "FORBIDDEN" });
      expect(await call(s, EV.roomEnd, { roomId: ROOM })).toMatchObject({ ok: false, code: "FORBIDDEN" });
    }
    expect(store.rooms.get(ROOM)!.name).toBe("Test room");
    expect(store.rooms.get(ROOM)!.isLocked).toBe(false);
  });

  it("rejects unknown fields in room settings patches (mass-assignment guard)", async () => {
    const host = await join(ids.host);
    const r = await call(host.s, EV.roomUpdate, { roomId: ROOM, patch: { hostId: ids.alice } });
    expect(r).toMatchObject({ ok: false, code: "BAD_REQUEST" });
    expect(store.rooms.get(ROOM)!.hostId).toBe(ids.host);
  });

  it("host can promote, lock and update settings; changes are broadcast and audited", async () => {
    const host = await join(ids.host);
    const alice = await join(ids.alice);
    const members = nextEvent<any[]>(alice.s, EV.members);
    expect((await call(host.s, EV.memberRole, { roomId: ROOM, userId: ids.alice, role: "moderator" })).ok).toBe(true);
    expect((await members).find((m) => m.userId === ids.alice).role).toBe("moderator");
    const updated = nextEvent(alice.s, EV.roomUpdated);
    expect((await call(host.s, EV.roomLock, { roomId: ROOM, locked: true })).ok).toBe(true);
    expect(await updated).toMatchObject({ isLocked: true });
    expect((await call(host.s, EV.roomUpdate, { roomId: ROOM, patch: { name: "Movie night" } })).ok).toBe(true);
    expect(store.rooms.get(ROOM)!.name).toBe("Movie night");
    expect(store.moderation.map((m) => m.action)).toEqual(expect.arrayContaining(["promote_moderator", "lock_room", "update_settings"]));
  });

  it("transfers ownership: new host gets control, old host is demoted", async () => {
    const host = await join(ids.host);
    const alice = await join(ids.alice);
    await setVideo(host.s);
    expect((await call(host.s, EV.roomTransfer, { roomId: ROOM, userId: ids.alice })).ok).toBe(true);
    expect(store.rooms.get(ROOM)!.hostId).toBe(ids.alice);
    expect((await control(alice.s, { type: "play", position: 1 })).ok).toBe(true);
    expect(await control(host.s, { type: "pause" })).toMatchObject({ ok: false, code: "FORBIDDEN" });
  });

  it("ending the room notifies everyone and blocks further joins", async () => {
    const host = await join(ids.host);
    const alice = await join(ids.alice);
    const ended = nextEvent(alice.s, EV.ended);
    expect((await call(host.s, EV.roomEnd, { roomId: ROOM })).ok).toBe(true);
    expect(await ended).toHaveProperty("reason");
    const s = await client(ids.bob);
    expect(await call(s, EV.join, { roomId: ROOM })).toMatchObject({ ok: false, code: "ROOM_NOT_FOUND" });
  });

  it("hands the host role to someone present when the host leaves", async () => {
    const host = await join(ids.host);
    await join(ids.mod);
    expect((await call(host.s, EV.leave, { roomId: ROOM })).ok).toBe(true);
    expect(store.rooms.get(ROOM)!.hostId).toBe(ids.mod);
    expect(store.rooms.get(ROOM)!.status).toBe("active");
  });

  it("ends the room when the host leaves an otherwise empty room", async () => {
    const host = await join(ids.host);
    expect((await call(host.s, EV.leave, { roomId: ROOM })).ok).toBe(true);
    expect(store.rooms.get(ROOM)!.status).toBe("ended");
  });
});

describe("presence and cleanup", () => {
  it("tracks who is online in the participant list", async () => {
    const host = await join(ids.host);
    const update = nextEvent<any[]>(host.s, EV.members);
    const alice = await join(ids.alice);
    const list = await update;
    expect(list.find((m) => m.userId === ids.alice).online).toBe(true);
    const offline = nextEvent<any[]>(host.s, EV.members);
    alice.s.disconnect();
    expect((await offline).find((m) => m.userId === ids.alice).online).toBe(false);
  });

  it("tells friends when someone comes online", async () => {
    const host = await client(ids.host);
    const online = nextEvent(host, EV.presence);
    await client(ids.alice);
    expect(await online).toEqual({ userId: ids.alice, online: true });
  });

  it("keeps participant_count in sync", async () => {
    await join(ids.host);
    await join(ids.alice);
    await new Promise((r) => setTimeout(r, 50));
    expect(store.participantCounts.get(ROOM)).toBe(2);
  });
});
