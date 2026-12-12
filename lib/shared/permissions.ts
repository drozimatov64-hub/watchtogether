/**
 * Role-based authorization matrix. The realtime server and server actions call `can()`;
 * the UI uses the same function only to hide controls. Roles are NEVER taken from the client.
 */

export type RoomRole = "host" | "moderator" | "member";

export type RoomAction =
  | "playback.control"
  | "video.change"
  | "chat.send"
  | "chat.delete.any"
  | "react"
  | "member.remove"
  | "member.mute"
  | "member.promote"
  | "room.lock"
  | "room.update"
  | "room.transfer"
  | "room.end"
  | "invite";

export interface RoomPermissionSettings {
  membersCanChat: boolean;
  membersCanReact: boolean;
  membersCanControlPlayback: boolean;
}

export function can(
  role: RoomRole,
  action: RoomAction,
  settings: RoomPermissionSettings,
  opts: { muted?: boolean } = {},
): boolean {
  if (role === "host") return true; // the host can never be muted or restricted

  switch (action) {
    case "playback.control":
    case "video.change":
      return settings.membersCanControlPlayback;
    case "chat.send":
      return settings.membersCanChat && !opts.muted;
    case "react":
      return settings.membersCanReact && !opts.muted;
    case "invite":
      return true;
    case "chat.delete.any":
    case "member.remove":
    case "member.mute":
      return role === "moderator";
    case "member.promote":
    case "room.lock":
    case "room.update":
    case "room.transfer":
    case "room.end":
      return false;
    default:
      return false;
  }
}

/**
 * Can `actorRole` act on a member holding `targetRole`?
 * Nobody acts on the host; moderators can only act on regular members; the host acts on anyone else.
 */
export function canActOnMember(actorRole: RoomRole, targetRole: RoomRole, sameUser: boolean): boolean {
  if (sameUser) return false;
  if (targetRole === "host") return false;
  if (actorRole === "host") return true;
  if (actorRole === "moderator") return targetRole === "member";
  return false;
}
