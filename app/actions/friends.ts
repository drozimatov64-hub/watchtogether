"use server";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { notify } from "@/lib/server/notify";
import { usernameSchema } from "@/lib/validation";
import { RateLimiter } from "@/lib/shared/rateLimit";

const requestLimiter = new RateLimiter(10, 10 / 600);
type R = { ok: boolean; message?: string; error?: string };

async function me() {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

export async function sendFriendRequestAction(rawUsername: string): Promise<R> {
  const { supabase, user } = await me();
  if (!user) return { ok: false, error: "Your session expired." };
  if (!requestLimiter.take(user.id)) return { ok: false, error: "Too many requests. Try again later." };
  const u = usernameSchema.safeParse(rawUsername.replace(/^@/, ""));
  if (!u.success) return { ok: false, error: "Enter a valid username." };

  const admin = supabaseAdmin();
  const { data: target } = await admin.from("profiles").select("id, display_name, allow_friend_requests").ilike("username", u.data).maybeSingle();
  // Same message for "doesn't exist" and "not accepting" avoids leaking account details
  if (!target || (!target.allow_friend_requests && target.id !== user.id)) return { ok: false, error: "We couldn't find anyone who can receive a request with that username." };
  if (target.id === user.id) return { ok: false, error: "That's you!" };

  const { data: existing } = await admin
    .from("friendships")
    .select("id, requester_id, addressee_id, status")
    .or(`and(requester_id.eq.${user.id},addressee_id.eq.${target.id}),and(requester_id.eq.${target.id},addressee_id.eq.${user.id})`)
    .maybeSingle();

  const { data: myProfile } = await supabase.from("profiles").select("display_name").eq("id", user.id).single();

  if (existing) {
    if (existing.status === "accepted") return { ok: false, error: "You're already friends." };
    if (existing.requester_id === user.id) return { ok: false, error: "Request already sent." };
    // they asked me first: accept
    await admin.from("friendships").update({ status: "accepted", responded_at: new Date().toISOString() }).eq("id", existing.id);
    await notify(target.id, "friend_accepted", `${myProfile?.display_name ?? "Someone"} accepted your friend request`, "", { userId: user.id });
    return { ok: true, message: `You and ${target.display_name} are now friends.` };
  }

  const { error } = await admin.from("friendships").insert({ requester_id: user.id, addressee_id: target.id });
  if (error) return { ok: false, error: "Couldn't send the request." };
  await notify(target.id, "friend_request", `${myProfile?.display_name ?? "Someone"} sent you a friend request`, "Open Friends to respond.", { userId: user.id });
  return { ok: true, message: `Request sent to ${target.display_name}.` };
}

export async function respondFriendRequestAction(friendshipId: string, accept: boolean): Promise<R> {
  const { supabase, user } = await me();
  if (!user) return { ok: false, error: "Your session expired." };
  const admin = supabaseAdmin();
  const { data: f } = await admin.from("friendships").select("id, requester_id, addressee_id, status").eq("id", friendshipId).maybeSingle();
  if (!f || f.addressee_id !== user.id || f.status !== "pending") return { ok: false, error: "This request is no longer available." };
  if (!accept) {
    await admin.from("friendships").delete().eq("id", f.id);
    return { ok: true, message: "Request declined." };
  }
  await admin.from("friendships").update({ status: "accepted", responded_at: new Date().toISOString() }).eq("id", f.id);
  const { data: p } = await supabase.from("profiles").select("display_name").eq("id", user.id).single();
  await notify(f.requester_id, "friend_accepted", `${p?.display_name ?? "Someone"} accepted your friend request`, "", { userId: user.id });
  return { ok: true, message: "Friend added." };
}

export async function removeFriendAction(friendshipId: string): Promise<R> {
  const { user } = await me();
  if (!user) return { ok: false, error: "Your session expired." };
  const admin = supabaseAdmin();
  const { data: f } = await admin.from("friendships").select("id, requester_id, addressee_id").eq("id", friendshipId).maybeSingle();
  if (!f || (f.requester_id !== user.id && f.addressee_id !== user.id)) return { ok: false, error: "Not found." };
  await admin.from("friendships").delete().eq("id", f.id);
  return { ok: true };
}
