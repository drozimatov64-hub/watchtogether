import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Lock, Users } from "lucide-react";
import { AuthShell } from "@/components/layout/auth-shell";
import { JoinForm } from "@/components/rooms/join-form";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { normalizeRoomCode } from "@/lib/utils";
import { getT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Join room" };
export const dynamic = "force-dynamic";

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const t = await getT();
  const user = await requireUser();
  const { code: raw } = await params;
  const code = normalizeRoomCode(raw);
  const admin = supabaseAdmin();
  const { data: room } = /^[A-Z0-9]{6,12}$/.test(code)
    ? await admin.from("rooms").select("id, name, description, host_id, has_password, is_locked, status, max_participants, participant_count").eq("code", code).maybeSingle()
    : { data: null };

  if (!room || room.status !== "active") {
    return (
      <AuthShell title={t("Room not found")} subtitle={t("This room doesn't exist or has ended.")}>
        <Link href="/rooms" className={buttonVariants({ variant: "secondary" })}>
          {t("Browse rooms")}
        </Link>
      </AuthShell>
    );
  }

  // Already inside? Go straight in (no password needed again).
  const { data: membership } = await admin.from("room_members").select("left_at, is_banned").eq("room_id", room.id).eq("user_id", user.id).maybeSingle();
  if (membership && !membership.is_banned && membership.left_at === null) redirect(`/room/${room.id}`);

  const { data: host } = await admin.from("profiles").select("display_name").eq("id", room.host_id).single();
  return (
    <AuthShell title={room.name} subtitle={room.description || t("Hosted by {name}", { name: host?.display_name ?? t("someone") })}>
      <div className="mb-5 flex flex-wrap gap-4 text-[13px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <Users className="h-4 w-4" aria-hidden /> {t("{count}/{max} in room", { count: room.participant_count, max: room.max_participants })}
        </span>
        {room.has_password && (
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-4 w-4" aria-hidden /> {t("Password protected")}
          </span>
        )}
      </div>
      {room.is_locked && <p className="mb-4 rounded-xl border border-warn/30 bg-warn/10 px-3.5 py-2.5 text-[13px] text-warn">{t("The host has locked this room. New people can't join right now.")}</p>}
      <JoinForm fixedCode={code} needsPassword={room.has_password} />
    </AuthShell>
  );
}
