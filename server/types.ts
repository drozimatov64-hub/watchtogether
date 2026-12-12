import type { PlaybackState } from "../lib/shared/playback";
import type { RoomRole } from "../lib/shared/permissions";

export interface RoomRecord {
  id: string;
  code: string;
  name: string;
  description: string;
  coverUrl: string | null;
  hostId: string;
  isPrivate: boolean;
  hasPassword: boolean;
  maxParticipants: number;
  isLocked: boolean;
  status: "active" | "ended";
  membersCanChat: boolean;
  membersCanReact: boolean;
  membersCanControlPlayback: boolean;
}

export interface MemberRecord {
  userId: string;
  role: RoomRole;
  muted: boolean;
  banned: boolean;
  left: boolean;
  joinedAt: string;
}

export interface ProfileRecord {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  showOnline: boolean;
}

export interface StoredMessage {
  id: string;
  roomId: string;
  userId: string;
  content: string;
  createdAt: string;
  deleted: boolean;
}

export type ModerationEntry = {
  roomId: string;
  actorId: string | null;
  targetId?: string | null;
  action:
    | "remove_member"
    | "mute_member"
    | "unmute_member"
    | "delete_message"
    | "promote_moderator"
    | "demote_moderator"
    | "lock_room"
    | "unlock_room"
    | "transfer_ownership"
    | "end_room"
    | "change_video"
    | "update_settings";
  reason?: string;
  metadata?: Record<string, unknown>;
};

/** Persistence boundary of the realtime server. Implemented by Supabase (prod) and memory (tests). */
export interface Store {
  getRoom(id: string): Promise<RoomRecord | null>;
  updateRoom(id: string, patch: Partial<Omit<RoomRecord, "id" | "code">>): Promise<void>;
  getMember(roomId: string, userId: string): Promise<MemberRecord | null>;
  listMembers(roomId: string): Promise<MemberRecord[]>;
  updateMember(roomId: string, userId: string, patch: Partial<Pick<MemberRecord, "role" | "muted" | "banned" | "left">>): Promise<void>;
  /** Atomically hands the host role to `newHostId`; the old host becomes a moderator. */
  transferHost(roomId: string, oldHostId: string, newHostId: string): Promise<void>;
  markMembersLeft(roomId: string, exceptUserId?: string): Promise<void>;
  getProfiles(ids: string[]): Promise<ProfileRecord[]>;
  getPlayback(roomId: string): Promise<PlaybackState | null>;
  savePlayback(roomId: string, state: PlaybackState): Promise<void>;
  recentMessages(roomId: string, limit: number): Promise<StoredMessage[]>;
  insertMessage(roomId: string, userId: string, content: string): Promise<StoredMessage>;
  getMessage(roomId: string, messageId: string): Promise<StoredMessage | null>;
  softDeleteMessage(roomId: string, messageId: string, byUserId: string): Promise<void>;
  logModeration(entry: ModerationEntry): Promise<void>;
  setParticipantCount(roomId: string, count: number): Promise<void>;
  touchHistory(userId: string, roomId: string, patch: { left?: boolean; videoTitle?: string | null }): Promise<void>;
  getFriendIds(userId: string): Promise<string[]>;
  mediaExists(path: string): Promise<boolean>;
  signMedia(path: string, expiresInSeconds: number): Promise<string | null>;
  touchLastSeen(userId: string): Promise<void>;
  endIdleRooms(olderThanMs: number): Promise<number>;
}

export interface AuthUser {
  id: string;
  email?: string | null;
}

export interface VoiceAdmin {
  muteParticipant(roomId: string, userId: string): Promise<void>;
  removeParticipant(roomId: string, userId: string): Promise<void>;
}

export interface RealtimeDeps {
  store: Store;
  authenticate: (token: string) => Promise<AuthUser | null>;
  allowedOrigins: string[] | "*";
  now?: () => number;
  heartbeatMs?: number;
  emptyRoomTtlMs?: number;
  voice?: VoiceAdmin | null;
  /** Optional: resolve a YouTube video title (oEmbed). Never required. */
  resolveYouTubeTitle?: (videoId: string) => Promise<string | null>;
  log?: (level: "info" | "warn" | "error", msg: string, extra?: unknown) => void;
}
