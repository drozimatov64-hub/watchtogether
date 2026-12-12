import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type NotifyKind = "friend_request" | "friend_accepted" | "room_invitation" | "friend_joined_room" | "room_update" | "account";

const PREF_COLUMN: Record<NotifyKind, string | null> = {
  friend_request: "friend_requests",
  friend_accepted: "friend_requests",
  room_invitation: "room_invitations",
  friend_joined_room: "friend_activity",
  room_update: "room_updates",
  account: null, // important account events are always delivered
};

/** Creates a notification unless the recipient disabled that category. Never throws (best-effort). */
export async function notify(userId: string, kind: NotifyKind, title: string, body = "", data: Record<string, unknown> = {}) {
  try {
    const admin = supabaseAdmin();
    const col = PREF_COLUMN[kind];
    if (col) {
      const { data: prefs } = await admin.from("notification_preferences").select(col).eq("user_id", userId).maybeSingle();
      if (prefs && (prefs as unknown as Record<string, boolean>)[col] === false) return;
    }
    await admin.from("notifications").insert({ user_id: userId, kind, title, body, data });
  } catch (e) {
    console.error("[notify] failed", e);
  }
}
