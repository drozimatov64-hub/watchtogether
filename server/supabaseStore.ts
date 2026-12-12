import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { PlaybackState } from "../lib/shared/playback";
import type { MemberRecord, ModerationEntry, ProfileRecord, RoomRecord, Store, StoredMessage } from "./types";

const ROOM_COLS =
  "id, code, name, description, cover_url, host_id, is_private, has_password, max_participants, is_locked, status, members_can_chat, members_can_react, members_can_control_playback";

type Row = Record<string, any>;

function toRoom(r: Row): RoomRecord {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    description: r.description ?? "",
    coverUrl: r.cover_url,
    hostId: r.host_id,
    isPrivate: r.is_private,
    hasPassword: r.has_password,
    maxParticipants: r.max_participants,
    isLocked: r.is_locked,
    status: r.status,
    membersCanChat: r.members_can_chat,
    membersCanReact: r.members_can_react,
    membersCanControlPlayback: r.members_can_control_playback,
  };
}

const ROOM_PATCH_MAP: Record<string, string> = {
  name: "name",
  description: "description",
  coverUrl: "cover_url",
  isPrivate: "is_private",
  maxParticipants: "max_participants",
  isLocked: "is_locked",
  status: "status",
  membersCanChat: "members_can_chat",
  membersCanReact: "members_can_react",
  membersCanControlPlayback: "members_can_control_playback",
  hostId: "host_id",
};

function toMember(r: Row): MemberRecord {
  return { userId: r.user_id, role: r.role, muted: r.is_muted, banned: r.is_banned, left: r.left_at !== null, joinedAt: r.joined_at };
}

function check<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data;
}

export class SupabaseStore implements Store {
  readonly db: SupabaseClient;

  constructor(url: string, serviceKey: string) {
    this.db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  }

  async getRoom(id: string) {
    const { data, error } = await this.db.from("rooms").select(ROOM_COLS).eq("id", id).maybeSingle();
    if (error) throw new Error(`getRoom: ${error.message}`);
    return data ? toRoom(data) : null;
  }

  async updateRoom(id: string, patch: Partial<RoomRecord>) {
    const row: Row = {};
    for (const [k, v] of Object.entries(patch)) {
      const col = ROOM_PATCH_MAP[k];
      if (col) row[col] = v;
    }
    if (row.status === "ended") row.ended_at = new Date().toISOString();
    if (Object.keys(row).length === 0) return;
    check(await this.db.from("rooms").update(row).eq("id", id), "updateRoom");
  }

  async getMember(roomId: string, userId: string) {
    const { data, error } = await this.db.from("room_members").select("*").eq("room_id", roomId).eq("user_id", userId).maybeSingle();
    if (error) throw new Error(`getMember: ${error.message}`);
    return data ? toMember(data) : null;
  }

  async listMembers(roomId: string) {
    const data = check(
      await this.db.from("room_members").select("*").eq("room_id", roomId).is("left_at", null).eq("is_banned", false),
      "listMembers",
    );
    return (data ?? []).map(toMember);
  }

  async updateMember(roomId: string, userId: string, patch: Partial<Pick<MemberRecord, "role" | "muted" | "banned" | "left">>) {
    const row: Row = {};
    if (patch.role !== undefined) row.role = patch.role;
    if (patch.muted !== undefined) row.is_muted = patch.muted;
    if (patch.banned !== undefined) row.is_banned = patch.banned;
    if (patch.left !== undefined) row.left_at = patch.left ? new Date().toISOString() : null;
    check(await this.db.from("room_members").update(row).eq("room_id", roomId).eq("user_id", userId), "updateMember");
  }

  async transferHost(roomId: string, oldHostId: string, newHostId: string) {
    check(await this.db.rpc("transfer_room_host", { p_room: roomId, p_old: oldHostId, p_new: newHostId }), "transferHost");
  }

  async markMembersLeft(roomId: string, exceptUserId?: string) {
    let q = this.db.from("room_members").update({ left_at: new Date().toISOString() }).eq("room_id", roomId).is("left_at", null);
    if (exceptUserId) q = q.neq("user_id", exceptUserId);
    check(await q, "markMembersLeft");
  }

  async getProfiles(ids: string[]): Promise<ProfileRecord[]> {
    if (ids.length === 0) return [];
    const data = check(
      await this.db.from("profiles").select("id, username, display_name, avatar_url, show_online_status").in("id", ids),
      "getProfiles",
    );
    return (data ?? []).map((p: Row) => ({
      id: p.id,
      username: p.username,
      displayName: p.display_name,
      avatarUrl: p.avatar_url,
      showOnline: p.show_online_status,
    }));
  }

  async getPlayback(roomId: string): Promise<PlaybackState | null> {
    const { data, error } = await this.db.from("room_playback_state").select("*").eq("room_id", roomId).maybeSingle();
    if (error) throw new Error(`getPlayback: ${error.message}`);
    if (!data) return null;
    return {
      videoSource: data.video_source,
      videoUrl: data.video_url,
      videoId: data.video_id,
      videoTitle: data.video_title,
      isPlaying: data.is_playing,
      position: data.position_seconds,
      rate: data.playback_rate,
      version: Number(data.version),
      anchorMs: new Date(data.updated_at).getTime(),
      updatedBy: data.updated_by,
    };
  }

  async savePlayback(roomId: string, s: PlaybackState) {
    check(
      await this.db.from("room_playback_state").upsert(
        {
          room_id: roomId,
          video_source: s.videoSource,
          video_url: s.videoUrl,
          video_id: s.videoId,
          video_title: s.videoTitle,
          is_playing: s.isPlaying,
          position_seconds: s.position,
          playback_rate: s.rate,
          version: s.version,
          updated_by: s.updatedBy,
          updated_at: new Date(s.anchorMs).toISOString(),
        },
        { onConflict: "room_id" },
      ),
      "savePlayback",
    );
  }

  async recentMessages(roomId: string, limit: number): Promise<StoredMessage[]> {
    const data = check(
      await this.db
        .from("room_messages")
        .select("id, room_id, user_id, content, created_at, deleted_at")
        .eq("room_id", roomId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(limit),
      "recentMessages",
    );
    return (data ?? [])
      .map((m: Row) => ({ id: m.id, roomId: m.room_id, userId: m.user_id, content: m.content, createdAt: m.created_at, deleted: false }))
      .reverse();
  }

  async insertMessage(roomId: string, userId: string, content: string): Promise<StoredMessage> {
    const m = check(
      await this.db.from("room_messages").insert({ room_id: roomId, user_id: userId, content }).select("id, room_id, user_id, content, created_at").single(),
      "insertMessage",
    ) as Row;
    return { id: m.id, roomId: m.room_id, userId: m.user_id, content: m.content, createdAt: m.created_at, deleted: false };
  }

  async getMessage(roomId: string, messageId: string): Promise<StoredMessage | null> {
    const { data, error } = await this.db
      .from("room_messages")
      .select("id, room_id, user_id, content, created_at")
      .eq("id", messageId)
      .eq("room_id", roomId)
      .is("deleted_at", null)
      .maybeSingle();
    if (error) throw new Error(`getMessage: ${error.message}`);
    return data ? { id: data.id, roomId: data.room_id, userId: data.user_id, content: data.content, createdAt: data.created_at, deleted: false } : null;
  }

  async softDeleteMessage(roomId: string, messageId: string, byUserId: string) {
    check(
      await this.db.from("room_messages").update({ deleted_at: new Date().toISOString(), deleted_by: byUserId }).eq("id", messageId).eq("room_id", roomId),
      "softDeleteMessage",
    );
  }

  async logModeration(e: ModerationEntry) {
    check(
      await this.db.from("moderation_actions").insert({
        room_id: e.roomId,
        actor_id: e.actorId,
        target_id: e.targetId ?? null,
        action: e.action,
        reason: e.reason ?? null,
        metadata: e.metadata ?? {},
      }),
      "logModeration",
    );
  }

  async setParticipantCount(roomId: string, count: number) {
    check(await this.db.from("rooms").update({ participant_count: count }).eq("id", roomId), "setParticipantCount");
  }

  async touchHistory(userId: string, roomId: string, patch: { left?: boolean; videoTitle?: string | null }) {
    const row: Row = {};
    if (patch.left) row.left_at = new Date().toISOString();
    if (patch.videoTitle !== undefined) row.last_video_title = patch.videoTitle;
    if (Object.keys(row).length === 0) return;
    check(await this.db.from("room_history").update(row).eq("user_id", userId).eq("room_id", roomId), "touchHistory");
  }

  async getFriendIds(userId: string) {
    const data = check(
      await this.db
        .from("friendships")
        .select("requester_id, addressee_id")
        .eq("status", "accepted")
        .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`),
      "getFriendIds",
    );
    return (data ?? []).map((f: Row) => (f.requester_id === userId ? f.addressee_id : f.requester_id));
  }

  async mediaExists(path: string) {
    const slash = path.lastIndexOf("/");
    const folder = path.slice(0, slash);
    const name = path.slice(slash + 1);
    const { data, error } = await this.db.storage.from("room-media").list(folder, { search: name, limit: 5 });
    if (error) return false;
    return (data ?? []).some((f) => f.name === name);
  }

  async signMedia(path: string, expiresInSeconds: number) {
    const { data, error } = await this.db.storage.from("room-media").createSignedUrl(path, expiresInSeconds);
    return error ? null : data.signedUrl;
  }

  async touchLastSeen(userId: string) {
    await this.db.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", userId);
  }

  async endIdleRooms(olderThanMs: number) {
    const cutoff = new Date(Date.now() - olderThanMs).toISOString();
    const { data, error } = await this.db
      .from("rooms")
      .update({ status: "ended", ended_at: new Date().toISOString() })
      .eq("status", "active")
      .eq("participant_count", 0)
      .lt("updated_at", cutoff)
      .select("id");
    if (error) return 0;
    return data?.length ?? 0;
  }
}
