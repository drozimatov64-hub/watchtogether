/** Wire protocol between browser and the Socket.IO realtime server. */
import { z } from "zod";
import type { PlaybackState } from "./playback";
import type { RoomRole } from "./permissions";

// ---------------------------------------------------------------------------
// Views sent to clients
// ---------------------------------------------------------------------------
export interface MemberView {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  role: RoomRole;
  muted: boolean;
  online: boolean;
}

export interface RoomView {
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
  membersCanChat: boolean;
  membersCanReact: boolean;
  membersCanControlPlayback: boolean;
}

export interface ChatMessageView {
  id: string;
  userId: string;
  content: string;
  createdAt: string;
}

export type PlaybackSnapshot = PlaybackState & { serverNow: number; actionId?: string };

export interface JoinSnapshot {
  room: RoomView;
  you: { userId: string; role: RoomRole; muted: boolean };
  members: MemberView[];
  playback: PlaybackSnapshot;
  messages: ChatMessageView[];
  serverNow: number;
}

export type Ack<T = Record<string, never>> = ({ ok: true } & T) | { ok: false; code: string; message: string };

// ---------------------------------------------------------------------------
// Inbound payload schemas (every payload is validated on the server)
// ---------------------------------------------------------------------------
const uuid = z.string().uuid();

export const joinPayload = z.object({ roomId: uuid });

export const controlPayload = z.object({
  roomId: uuid,
  actionId: z.string().min(1).max(64),
  action: z.discriminatedUnion("type", [
    z.object({ type: z.literal("play"), position: z.number().finite().optional() }),
    z.object({ type: z.literal("pause"), position: z.number().finite().optional() }),
    z.object({ type: z.literal("seek"), position: z.number().finite() }),
    z.object({ type: z.literal("rate"), rate: z.number().finite() }),
  ]),
});

export const setVideoPayload = z.object({
  roomId: uuid,
  actionId: z.string().min(1).max(64),
  kind: z.enum(["url", "upload"]),
  url: z.string().max(2048).optional(),
  uploadPath: z.string().max(300).optional(),
  title: z.string().max(200).optional(),
});

export const chatSendPayload = z.object({
  roomId: uuid,
  clientId: z.string().min(1).max(64),
  content: z.string().max(2000),
});

export const chatDeletePayload = z.object({ roomId: uuid, messageId: uuid });
export const typingPayload = z.object({ roomId: uuid, typing: z.boolean() });
export const reactionPayload = z.object({ roomId: uuid, emoji: z.string().min(1).max(8) });
export const memberTargetPayload = z.object({ roomId: uuid, userId: uuid });
export const memberMutePayload = z.object({ roomId: uuid, userId: uuid, muted: z.boolean() });
export const memberRolePayload = z.object({ roomId: uuid, userId: uuid, role: z.enum(["moderator", "member"]) });
export const roomOnlyPayload = z.object({ roomId: uuid });
export const lockPayload = z.object({ roomId: uuid, locked: z.boolean() });
export const roomUpdatePayload = z.object({
  roomId: uuid,
  patch: z
    .object({
      name: z.string().trim().min(1).max(80).optional(),
      description: z.string().trim().max(500).optional(),
      maxParticipants: z.number().int().min(2).max(50).optional(),
      membersCanChat: z.boolean().optional(),
      membersCanReact: z.boolean().optional(),
      membersCanControlPlayback: z.boolean().optional(),
    })
    .strict(),
});

export const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🔥", "👏", "🎉"] as const;

// ---------------------------------------------------------------------------
// Event names (typed constants avoid typos on both sides)
// ---------------------------------------------------------------------------
export const EV = {
  // client -> server
  join: "room:join",
  leave: "room:leave",
  control: "playback:control",
  setVideo: "playback:setVideo",
  syncRequest: "sync:request",
  timePing: "time:ping",
  chatSend: "chat:send",
  chatDelete: "chat:delete",
  chatTyping: "chat:typing",
  react: "reaction:send",
  memberRemove: "member:remove",
  memberMute: "member:mute",
  memberRole: "member:role",
  roomTransfer: "room:transfer",
  roomLock: "room:lock",
  roomUpdate: "room:update",
  roomEnd: "room:end",
  mediaUrl: "media:signedUrl",
  // server -> client
  playbackState: "playback:state",
  playbackHeartbeat: "playback:heartbeat",
  members: "room:members",
  roomUpdated: "room:updated",
  chatMessage: "chat:message",
  chatDeleted: "chat:deleted",
  typing: "chat:typing:update",
  reaction: "reaction:new",
  removed: "member:removed",
  ended: "room:ended",
  presence: "presence:update",
  presenceInit: "presence:init",
  notice: "room:notice",
} as const;
