import { AccessToken } from "livekit-server-sdk";
import { z } from "zod";
import { livekitConfig, livekitRoomName } from "@/lib/server/livekit";
import { supabaseServer } from "@/lib/supabase/server";
import { RateLimiter } from "@/lib/shared/rateLimit";

export const dynamic = "force-dynamic";

const body = z.object({ roomId: z.string().uuid() });
const limiter = new RateLimiter(5, 0.2); // 5 burst, then one token every 5s per user

export async function POST(req: Request) {
  const cfg = livekitConfig();
  if (!cfg) return Response.json({ error: "VOICE_NOT_CONFIGURED", message: "Voice chat isn't set up on this server." }, { status: 503 });

  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "UNAUTHENTICATED", message: "Please sign in." }, { status: 401 });
  if (!limiter.take(user.id)) return Response.json({ error: "RATE_LIMITED", message: "Too many attempts. Try again in a few seconds." }, { status: 429 });

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "BAD_REQUEST", message: "Invalid request." }, { status: 400 });
  const { roomId } = parsed.data;

  // RLS: a user can only read their own active membership (and members of rooms they belong to).
  const { data: membership } = await supabase.from("room_members").select("role, is_muted, left_at, is_banned").eq("room_id", roomId).eq("user_id", user.id).maybeSingle();
  if (!membership || membership.left_at !== null || membership.is_banned) return Response.json({ error: "NOT_MEMBER", message: "You're not in this room." }, { status: 403 });

  const { data: profile } = await supabase.from("profiles").select("display_name").eq("id", user.id).single();

  const at = new AccessToken(cfg.key, cfg.secret, { identity: user.id, name: profile?.display_name ?? "Guest", ttl: "2h" });
  at.addGrant({
    room: livekitRoomName(roomId),
    roomJoin: true,
    canSubscribe: true,
    canPublish: !membership.is_muted, // server-side mute: muted members get no publish rights
    canPublishData: false,
  });
  return Response.json({ token: await at.toJwt(), url: cfg.url, canPublish: !membership.is_muted });
}
