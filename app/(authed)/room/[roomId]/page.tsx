import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { RoomClient } from "@/components/room/room-client";
import { requireUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Room" };
export const dynamic = "force-dynamic";

export default async function RoomPage({ params }: { params: Promise<{ roomId: string }> }) {
  const user = await requireUser();
  const { roomId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(roomId)) notFound();

  // RLS: only returns a row if you're an active member.
  const supabase = await supabaseServer();
  const { data: membership } = await supabase.from("room_members").select("room_id").eq("room_id", roomId).eq("user_id", user.id).is("left_at", null).eq("is_banned", false).maybeSingle();

  if (!membership) {
    const { data: room } = await supabaseAdmin().from("rooms").select("code, status").eq("id", roomId).maybeSingle();
    if (!room) notFound();
    redirect(`/join/${room.code}`);
  }
  return <RoomClient roomId={roomId} userId={user.id} />;
}
