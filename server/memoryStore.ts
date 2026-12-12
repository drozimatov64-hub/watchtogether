/**
 * In-memory Store used by unit/integration tests only. It is never wired into the production server.
 */
import { randomUUID } from "node:crypto";
import type { PlaybackState } from "../lib/shared/playback";
import type { MemberRecord, ModerationEntry, ProfileRecord, RoomRecord, Store, StoredMessage } from "./types";

export class MemoryStore implements Store {
  rooms = new Map<string, RoomRecord>();
  members = new Map<string, MemberRecord>(); // key roomId:userId
  profiles = new Map<string, ProfileRecord>();
  playback = new Map<string, PlaybackState>();
  messages: StoredMessage[] = [];
  moderation: ModerationEntry[] = [];
  friends = new Map<string, Set<string>>();
  media = new Set<string>();
  participantCounts = new Map<string, number>();
  history: Array<{ userId: string; roomId: string; left?: boolean }> = [];

  private k(roomId: string, userId: string) {
    return `${roomId}:${userId}`;
  }

  // --- test helpers --------------------------------------------------------
  addProfile(id: string, username: string, showOnline = true) {
    this.profiles.set(id, { id, username, displayName: username.toUpperCase(), avatarUrl: null, showOnline });
  }
  addRoom(partial: Partial<RoomRecord> & { id: string; hostId: string }): RoomRecord {
    const room: RoomRecord = {
      code: "ABCD1234",
      name: "Test room",
      description: "",
      coverUrl: null,
      isPrivate: false,
      hasPassword: false,
      maxParticipants: 10,
      isLocked: false,
      status: "active",
      membersCanChat: true,
      membersCanReact: true,
      membersCanControlPlayback: false,
      ...partial,
    };
    this.rooms.set(room.id, room);
    this.addMember(room.id, room.hostId, "host");
    return room;
  }
  addMember(roomId: string, userId: string, role: MemberRecord["role"] = "member") {
    this.members.set(this.k(roomId, userId), {
      userId,
      role,
      muted: false,
      banned: false,
      left: false,
      joinedAt: new Date().toISOString(),
    });
  }
  makeFriends(a: string, b: string) {
    if (!this.friends.has(a)) this.friends.set(a, new Set());
    if (!this.friends.has(b)) this.friends.set(b, new Set());
    this.friends.get(a)!.add(b);
    this.friends.get(b)!.add(a);
  }

  // --- Store ---------------------------------------------------------------
  async getRoom(id: string) {
    const r = this.rooms.get(id);
    return r ? { ...r } : null;
  }
  async updateRoom(id: string, patch: Partial<RoomRecord>) {
    const r = this.rooms.get(id);
    if (r) Object.assign(r, patch);
  }
  async getMember(roomId: string, userId: string) {
    const m = this.members.get(this.k(roomId, userId));
    return m ? { ...m } : null;
  }
  async listMembers(roomId: string) {
    return [...this.members.entries()]
      .filter(([key, m]) => key.startsWith(`${roomId}:`) && !m.left && !m.banned)
      .map(([, m]) => ({ ...m }));
  }
  async updateMember(roomId: string, userId: string, patch: Partial<MemberRecord>) {
    const m = this.members.get(this.k(roomId, userId));
    if (m) Object.assign(m, patch);
  }
  async transferHost(roomId: string, oldHostId: string, newHostId: string) {
    const o = this.members.get(this.k(roomId, oldHostId));
    const n = this.members.get(this.k(roomId, newHostId));
    if (o) o.role = "moderator";
    if (n) n.role = "host";
    const r = this.rooms.get(roomId);
    if (r) r.hostId = newHostId;
  }
  async markMembersLeft(roomId: string, exceptUserId?: string) {
    for (const [key, m] of this.members) {
      if (key.startsWith(`${roomId}:`) && m.userId !== exceptUserId) m.left = true;
    }
  }
  async getProfiles(ids: string[]) {
    return ids.map((id) => this.profiles.get(id)).filter(Boolean) as ProfileRecord[];
  }
  async getPlayback(roomId: string) {
    const p = this.playback.get(roomId);
    return p ? { ...p } : null;
  }
  async savePlayback(roomId: string, state: PlaybackState) {
    this.playback.set(roomId, { ...state });
  }
  async recentMessages(roomId: string, limit: number) {
    return this.messages.filter((m) => m.roomId === roomId && !m.deleted).slice(-limit);
  }
  async insertMessage(roomId: string, userId: string, content: string) {
    const m: StoredMessage = { id: randomUUID(), roomId, userId, content, createdAt: new Date().toISOString(), deleted: false };
    this.messages.push(m);
    return m;
  }
  async getMessage(roomId: string, messageId: string) {
    return this.messages.find((m) => m.id === messageId && m.roomId === roomId && !m.deleted) ?? null;
  }
  async softDeleteMessage(roomId: string, messageId: string) {
    const m = this.messages.find((x) => x.id === messageId && x.roomId === roomId);
    if (m) m.deleted = true;
  }
  async logModeration(entry: ModerationEntry) {
    this.moderation.push(entry);
  }
  async setParticipantCount(roomId: string, count: number) {
    this.participantCounts.set(roomId, count);
  }
  async touchHistory(userId: string, roomId: string, patch: { left?: boolean }) {
    this.history.push({ userId, roomId, left: patch.left });
  }
  async getFriendIds(userId: string) {
    return [...(this.friends.get(userId) ?? [])];
  }
  async mediaExists(path: string) {
    return this.media.has(path);
  }
  async signMedia(path: string) {
    return this.media.has(path) ? `https://signed.example/${path}?token=test` : null;
  }
  async touchLastSeen() {}
  async endIdleRooms() {
    return 0;
  }
}
