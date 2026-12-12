import "server-only";
import { supabaseServer } from "@/lib/supabase/server";

const ROOM_COLS = "id, code, name, description, cover_url, is_private, has_password, is_locked, max_participants, participant_count, status, host_id";

export async function getFriends(userId: string) {
  const supabase = await supabaseServer();
  const { data: rows } = await supabase.from("friendships").select("id, requester_id, addressee_id, status, created_at").or(`requester_id.eq.${userId},addressee_id.eq.${userId}`);
  const list = rows ?? [];
  const otherIds = [...new Set(list.map((r) => (r.requester_id === userId ? r.addressee_id : r.requester_id)))];
  const { data: profiles } = otherIds.length ? await supabase.from("profiles").select("id, username, display_name, avatar_url").in("id", otherIds) : { data: [] };
  const byId = new Map((profiles ?? []).map((p) => [p.id, p]));
  const friends: { friendshipId: string; profile: { id: string; username: string; display_name: string; avatar_url: string | null } }[] = [];
  const incoming: typeof friends = [];
  const outgoing: typeof friends = [];
  for (const r of list) {
    const otherId = r.requester_id === userId ? r.addressee_id : r.requester_id;
    const profile = byId.get(otherId);
    if (!profile) continue;
    const item = { friendshipId: r.id, profile };
    if (r.status === "accepted") friends.push(item);
    else if (r.addressee_id === userId) incoming.push(item);
    else outgoing.push(item);
  }
  return { friends, incoming, outgoing };
}

export async function getPublicRooms(opts: { q?: string; limit?: number } = {}) {
  const supabase = await supabaseServer();
  let query = supabase.from("rooms").select(ROOM_COLS).eq("status", "active").eq("is_private", false).order("participant_count", { ascending: false }).order("created_at", { ascending: false }).limit(opts.limit ?? 24);
  if (opts.q) query = query.ilike("name", `%${opts.q.replace(/[%_,()]/g, " ")}%`);
  const { data } = await query;
  return await withHostNames(data ?? []);
}

export async function getMyRooms(userId: string) {
  const supabase = await supabaseServer();
  const { data: memberships } = await supabase.from("room_members").select("room_id, role").eq("user_id", userId).is("left_at", null);
  const ids = (memberships ?? []).map((m) => m.room_id);
  if (ids.length === 0) return [];
  const { data } = await supabase.from("rooms").select(ROOM_COLS).in("id", ids).eq("status", "active").order("created_at", { ascending: false });
  return await withHostNames(data ?? []);
}

async function withHostNames<T extends { host_id: string }>(rooms: T[]): Promise<(T & { hostName?: string })[]> {
  if (rooms.length === 0) return [];
  const supabase = await supabaseServer();
  const ids = [...new Set(rooms.map((r) => r.host_id))];
  const { data: hosts } = await supabase.from("profiles").select("id, display_name").in("id", ids);
  const map = new Map((hosts ?? []).map((h) => [h.id, h.display_name]));
  return rooms.map((r) => ({ ...r, hostName: map.get(r.host_id) }));
}
