"use server";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { afterJoin, joinMember, JOIN_MESSAGES } from "@/lib/server/rooms";
import { notify } from "@/lib/server/notify";
import { generateRoomCode, extractRoomCode } from "@/lib/utils";
import { createRoomSchema, zodFieldErrors, type FormState } from "@/lib/validation";
import { isValidUploadPath, parseVideoUrl } from "@/lib/shared/video";
import { RateLimiter } from "@/lib/shared/rateLimit";

const passwordAttempts = new RateLimiter(5, 5 / 60); // 5 tries, then ~1 per 12s
const roomCreations = new RateLimiter(5, 5 / 600);

async function me() {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

async function youtubeTitle(videoId: string): Promise<string | null> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) return null;
    const j = (await res.json()) as { title?: string };
    return typeof j.title === "string" ? j.title.slice(0, 200) : null;
  } catch {
    return null;
  }
}

export async function createRoomAction(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await me();
  if (!user) return { error: "Your session expired. Please sign in again." };
  if (!roomCreations.take(user.id)) return { error: "You're creating rooms too quickly. Try again in a few minutes." };

  const parsed = createRoomSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    visibility: formData.get("visibility") ?? "public",
    maxParticipants: formData.get("maxParticipants") ?? 10,
    password: formData.get("password") ?? "",
    videoUrl: formData.get("videoUrl") ?? "",
    uploadPath: formData.get("uploadPath") ?? "",
    coverUrl: formData.get("coverUrl") ?? "",
    membersCanChat: formData.get("membersCanChat") === "on",
    membersCanReact: formData.get("membersCanReact") === "on",
    membersCanControlPlayback: formData.get("membersCanControlPlayback") === "on",
  });
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error) };
  const v = parsed.data;
  if (v.password && v.password.length < 4) return { fieldErrors: { password: "Use at least 4 characters" } };

  const admin = supabaseAdmin();

  // Limit active rooms per user (abuse protection)
  const { count } = await admin.from("rooms").select("id", { count: "exact", head: true }).eq("host_id", user.id).eq("status", "active");
  if ((count ?? 0) >= 10) return { error: "You already host 10 active rooms. End one before creating another." };

  // Video source
  let video: { source: "youtube" | "direct" | "upload"; url: string; videoId?: string; title?: string | null } | null = null;
  if (v.uploadPath) {
    if (!isValidUploadPath(v.uploadPath, user.id)) return { fieldErrors: { videoUrl: "That upload isn't valid." } };
    const slash = v.uploadPath.lastIndexOf("/");
    const { data: files } = await admin.storage.from("room-media").list(v.uploadPath.slice(0, slash), { search: v.uploadPath.slice(slash + 1), limit: 3 });
    if (!files?.some((f) => f.name === v.uploadPath.slice(slash + 1))) return { fieldErrors: { videoUrl: "The uploaded file wasn't found. Try uploading again." } };
    video = { source: "upload", url: v.uploadPath };
  } else if (v.videoUrl) {
    const p = parseVideoUrl(v.videoUrl);
    if (!p.ok) return { fieldErrors: { videoUrl: p.message } };
    video = p.source === "youtube" ? { source: "youtube", url: p.url, videoId: p.videoId, title: await youtubeTitle(p.videoId) } : { source: "direct", url: p.url };
  }

  // Cover must live in the caller's own folder of our storage bucket
  let coverUrl: string | null = null;
  if (v.coverUrl) {
    const prefix = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/room-covers/${user.id}/`;
    if (!v.coverUrl.startsWith(prefix)) return { fieldErrors: { coverUrl: "Invalid cover image." } };
    coverUrl = v.coverUrl;
  }

  const passwordHash = v.password ? await bcrypt.hash(v.password, 10) : null;

  let room: { id: string; code: string } | null = null;
  for (let attempt = 0; attempt < 5 && !room; attempt++) {
    const { data, error } = await admin
      .from("rooms")
      .insert({
        code: generateRoomCode(8),
        name: v.name,
        description: v.description,
        cover_url: coverUrl,
        host_id: user.id,
        is_private: v.visibility === "private",
        password_hash: passwordHash,
        max_participants: v.maxParticipants,
        members_can_chat: v.membersCanChat,
        members_can_react: v.membersCanReact,
        members_can_control_playback: v.membersCanControlPlayback,
      })
      .select("id, code")
      .single();
    if (!error) room = data;
    else if (error.code !== "23505") {
      console.error("[createRoom]", error);
      return { error: "We couldn't create the room. Please try again." };
    }
  }
  if (!room) return { error: "We couldn't generate a unique room code. Please try again." };

  const status = await joinMember(room.id, user.id);
  if (status !== "ok") return { error: JOIN_MESSAGES[status as keyof typeof JOIN_MESSAGES] };

  await admin.from("room_playback_state").insert({
    room_id: room.id,
    video_source: video?.source ?? "none",
    video_url: video?.url ?? null,
    video_id: video?.videoId ?? null,
    video_title: video?.title ?? null,
    version: video ? 1 : 0,
    updated_by: user.id,
  });
  const { data: profile } = await supabase.from("profiles").select("display_name").eq("id", user.id).single();
  await afterJoin({ id: room.id, code: room.code, name: v.name, is_private: v.visibility === "private" }, user, profile?.display_name ?? "Someone");

  redirect(`/room/${room.id}`);
}

export async function joinRoomAction(_: FormState, formData: FormData): Promise<FormState> {
  const { user } = await me();
  if (!user) return { error: "Your session expired. Please sign in again." };
  const code = extractRoomCode(String(formData.get("code") ?? ""));
  if (!code) return { fieldErrors: { code: "Enter a valid room code or invite link" } };
  const res = await joinByCode(user.id, code, String(formData.get("password") ?? ""));
  if (!res.ok) return res.state;
  redirect(`/room/${res.roomId}`);
}

type JoinResult = { ok: true; roomId: string } | { ok: false; state: FormState };

export async function joinByCode(userId: string, code: string, password: string): Promise<JoinResult> {
  const admin = supabaseAdmin();
  const { data: room } = await admin
    .from("rooms")
    .select("id, code, name, host_id, is_private, password_hash, status")
    .eq("code", code)
    .maybeSingle();
  if (!room || room.status !== "active") return { ok: false, state: { error: "We couldn't find an active room with that code." } };

  // Existing active members and the host never need the password again
  const { data: existing } = await admin.from("room_members").select("left_at, is_banned").eq("room_id", room.id).eq("user_id", userId).maybeSingle();
  if (existing?.is_banned) return { ok: false, state: { error: JOIN_MESSAGES.banned } };
  const alreadyIn = !!existing && existing.left_at === null;

  if (room.password_hash && !alreadyIn && room.host_id !== userId) {
    // invited users may skip the password
    const { data: inv } = await admin.from("room_invitations").select("id").eq("room_id", room.id).eq("invitee_id", userId).eq("status", "pending").maybeSingle();
    if (!inv) {
      if (!password) return { ok: false, state: { error: "This room is password protected.", fieldErrors: { password: "Enter the room password" } } };
      if (!passwordAttempts.take(`${userId}:${room.id}`)) return { ok: false, state: { error: "Too many attempts. Wait a moment and try again." } };
      const ok = await bcrypt.compare(password, room.password_hash);
      if (!ok) return { ok: false, state: { fieldErrors: { password: "Incorrect password" } } };
    }
  }

  const status = await joinMember(room.id, userId);
  if (status !== "ok") return { ok: false, state: { error: JOIN_MESSAGES[status] } };
  if (!alreadyIn) {
    const { data: p } = await admin.from("profiles").select("display_name").eq("id", userId).single();
    await afterJoin(room, { id: userId }, p?.display_name ?? "Someone");
  }
  return { ok: true, roomId: room.id };
}

export async function inviteFriendsAction(roomId: string, friendIds: string[]): Promise<{ ok: boolean; invited: number; error?: string }> {
  const { supabase, user } = await me();
  if (!user) return { ok: false, invited: 0, error: "Your session expired." };
  if (!Array.isArray(friendIds) || friendIds.length === 0 || friendIds.length > 50) return { ok: false, invited: 0, error: "Pick at least one friend." };

  // caller must be a current member (RLS: only visible if so)
  const { data: membership } = await supabase.from("room_members").select("role, left_at").eq("room_id", roomId).eq("user_id", user.id).maybeSingle();
  if (!membership || membership.left_at) return { ok: false, invited: 0, error: "You're not in this room." };

  const admin = supabaseAdmin();
  const { data: room } = await admin.from("rooms").select("id, name, code, status").eq("id", roomId).single();
  if (!room || room.status !== "active") return { ok: false, invited: 0, error: "This room has ended." };
  const { data: me_ } = await supabase.from("profiles").select("display_name").eq("id", user.id).single();

  const { data: friendships } = await admin.from("friendships").select("requester_id, addressee_id").eq("status", "accepted").or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);
  const friendSet = new Set((friendships ?? []).map((f) => (f.requester_id === user.id ? f.addressee_id : f.requester_id)));

  let invited = 0;
  for (const id of new Set(friendIds)) {
    if (!friendSet.has(id)) continue; // only friends can be invited
    const { data: active } = await admin.from("room_members").select("id").eq("room_id", roomId).eq("user_id", id).is("left_at", null).maybeSingle();
    if (active) continue;
    const { error } = await admin.from("room_invitations").insert({ room_id: roomId, inviter_id: user.id, invitee_id: id });
    if (error && error.code !== "23505") continue;
    if (!error) {
      invited++;
      await notify(id, "room_invitation", `${me_?.display_name ?? "A friend"} invited you to "${room.name}"`, "Join the watch party.", { roomId, roomCode: room.code });
    }
  }
  return { ok: true, invited };
}

export async function respondInvitationAction(invitationId: string, accept: boolean): Promise<{ ok: boolean; roomId?: string; error?: string }> {
  const { user } = await me();
  if (!user) return { ok: false, error: "Your session expired." };
  const admin = supabaseAdmin();
  const { data: inv } = await admin.from("room_invitations").select("id, room_id, invitee_id, status").eq("id", invitationId).maybeSingle();
  if (!inv || inv.invitee_id !== user.id || inv.status !== "pending") return { ok: false, error: "This invitation is no longer available." };
  if (!accept) {
    await admin.from("room_invitations").update({ status: "declined", responded_at: new Date().toISOString() }).eq("id", inv.id);
    return { ok: true };
  }
  const { data: room } = await admin.from("rooms").select("id, code, name, is_private, status").eq("id", inv.room_id).single();
  if (!room || room.status !== "active") {
    await admin.from("room_invitations").update({ status: "revoked", responded_at: new Date().toISOString() }).eq("id", inv.id);
    return { ok: false, error: "This room has ended." };
  }
  const status = await joinMember(room.id, user.id);
  if (status !== "ok") return { ok: false, error: JOIN_MESSAGES[status] };
  const { data: p } = await admin.from("profiles").select("display_name").eq("id", user.id).single();
  await afterJoin(room, user, p?.display_name ?? "Someone");
  return { ok: true, roomId: room.id };
}

/** Signed URL for a user's own upload preview is not needed; playback URLs are minted by the realtime server. */
export async function leaveRoomAction(roomId: string): Promise<{ ok: boolean }> {
  const { user } = await me();
  if (!user) return { ok: false };
  const admin = supabaseAdmin();
  await admin.from("room_members").update({ left_at: new Date().toISOString() }).eq("room_id", roomId).eq("user_id", user.id).neq("role", "host");
  await admin.from("room_history").update({ left_at: new Date().toISOString() }).eq("room_id", roomId).eq("user_id", user.id);
  return { ok: true };
}
