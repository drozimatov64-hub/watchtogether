import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { notify } from "./notify";

export type JoinStatus = "ok" | "ended" | "banned" | "locked" | "full";

export const JOIN_MESSAGES: Record<Exclude<JoinStatus, "ok">, string> = {
  ended: "This room has ended or doesn't exist.",
  banned: "You were removed from this room and can't rejoin.",
  locked: "The host has locked this room. Ask them to let you in.",
  full: "This room is full.",
};

/** Atomic capacity/lock/ban-checked join (SQL function, service role only). */
export async function joinMember(roomId: string, userId: string): Promise<JoinStatus> {
  const admin = supabaseAdmin();
  const { data, error } = await admin.rpc("join_room_member", { p_room: roomId, p_user: userId });
  if (error) throw new Error(`join_room_member: ${error.message}`);
  return data as JoinStatus;
}

/** Records history, resolves invitations and (for public rooms) lets friends know. */
export async function afterJoin(room: { id: string; code: string; name: string; is_private: boolean }, user: { id: string }, displayName: string) {
  const admin = supabaseAdmin();
  await admin
    .from("room_history")
    .upsert({ user_id: user.id, room_id: room.id, room_name: room.name, room_code: room.code, joined_at: new Date().toISOString(), left_at: null }, { onConflict: "user_id,room_id" });
  await admin.from("room_invitations").update({ status: "accepted", responded_at: new Date().toISOString() }).eq("room_id", room.id).eq("invitee_id", user.id).eq("status", "pending");

  if (!room.is_private) {
    const { data: fs } = await admin.from("friendships").select("requester_id, addressee_id").eq("status", "accepted").or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);
    for (const f of fs ?? []) {
      const friendId = f.requester_id === user.id ? f.addressee_id : f.requester_id;
      await notify(friendId, "friend_joined_room", `${displayName} joined "${room.name}"`, "Tap to join them.", { roomCode: room.code, roomId: room.id });
    }
  }
}
