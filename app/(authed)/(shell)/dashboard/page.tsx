import type { Metadata } from "next";
import Link from "next/link";
import { Activity, Bell, DoorOpen, Mail, Plus, Users } from "lucide-react";
import { FriendsOnline } from "@/components/friends/friends-online";
import { PageHeader } from "@/components/layout/page-header";
import { InvitationList, type InvitationItem } from "@/components/rooms/invitations";
import { JoinDialog } from "@/components/rooms/join-dialog";
import { RoomCard } from "@/components/rooms/room-card";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getMyProfile, requireUser } from "@/lib/server/auth";
import { getFriends, getMyRooms, getPublicRooms } from "@/lib/server/queries";
import { supabaseServer } from "@/lib/supabase/server";
import { timeAgo } from "@/lib/utils";
import { getT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const t = await getT();
  const user = await requireUser();
  const profile = await getMyProfile();
  const supabase = await supabaseServer();

  const [myRooms, publicRooms, friendsData, historyRes, invitesRes, notifRes] = await Promise.all([
    getMyRooms(user.id),
    getPublicRooms({ limit: 6 }),
    getFriends(user.id),
    supabase.from("room_history").select("id, room_id, room_name, room_code, last_video_title, joined_at").order("joined_at", { ascending: false }).limit(5),
    supabase.from("room_invitations").select("id, created_at, room_id, inviter_id").eq("invitee_id", user.id).eq("status", "pending").order("created_at", { ascending: false }).limit(10),
    supabase.from("notifications").select("id, title, created_at, read_at").order("created_at", { ascending: false }).limit(6),
  ]);

  const invites = invitesRes.data ?? [];
  const inviteRoomIds = invites.map((i) => i.room_id);
  const inviterIds = invites.map((i) => i.inviter_id);
  const [{ data: inviteRooms }, { data: inviters }] = await Promise.all([
    inviteRoomIds.length ? supabase.from("rooms").select("id, name").in("id", inviteRoomIds) : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    inviterIds.length ? supabase.from("profiles").select("id, display_name, avatar_url").in("id", inviterIds) : Promise.resolve({ data: [] as { id: string; display_name: string; avatar_url: string | null }[] }),
  ]);
  const invitationItems: InvitationItem[] = invites
    .map((i) => {
      const room = inviteRooms?.find((r) => r.id === i.room_id);
      const inviter = inviters?.find((p) => p.id === i.inviter_id);
      if (!room || !inviter) return null;
      return { id: i.id, created_at: i.created_at, roomName: room.name, inviterName: inviter.display_name, inviterAvatar: inviter.avatar_url };
    })
    .filter((x): x is InvitationItem => x !== null);

  const myIds = new Set(myRooms.map((r) => r.id));
  const discover = publicRooms.filter((r) => !myIds.has(r.id)).slice(0, 3);
  const firstName = (profile?.display_name ?? "there").split(" ")[0];

  return (
    <>
      <PageHeader
        title={t("Welcome back, {name}", { name: firstName })}
        description={t("Start a watch party or jump into one.")}
        actions={
          <>
            <JoinDialog />
            <Link href="/rooms/create" className={buttonVariants()}>
              <Plus className="h-4 w-4" /> {t("Create room")}
            </Link>
          </>
        }
      />

      {invitationItems.length > 0 && (
        <Card className="mb-6 border-accent/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-accent-light" aria-hidden /> {t("Invitations")}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            <InvitationList items={invitationItems} />
          </CardContent>
        </Card>
      )}

      <section aria-labelledby="active-rooms" className="mb-8">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="active-rooms" className="text-[15px] font-semibold">
            {t("Your active rooms")}
          </h2>
          <Link href="/rooms" className="text-[13px] text-muted hover:text-fg">
            {t("View all")}
          </Link>
        </div>
        {myRooms.length === 0 ? (
          <EmptyState
            icon={DoorOpen}
            title={t("No active rooms")}
            description={t("Create a room or join one with a code to see it here.")}
            action={
              <Link href="/rooms/create" className={buttonVariants({ size: "sm" })}>
                {t("Create your first room")}
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {myRooms.slice(0, 6).map((r) => (
              <RoomCard key={r.id} room={r} href={`/room/${r.id}`} cta="Resume" />
            ))}
          </div>
        )}
      </section>

      {discover.length > 0 && (
        <section aria-labelledby="live-now" className="mb-8">
          <h2 id="live-now" className="mb-4 text-[15px] font-semibold">
            {t("Live now in public rooms")}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {discover.map((r) => (
              <RoomCard key={r.id} room={r} />
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-muted" aria-hidden /> {t("Friends online")}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-3">
            <FriendsOnline friends={friendsData.friends.map((f) => f.profile)} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("Recent rooms")}</CardTitle>
            <Link href="/history" className="text-[13px] text-muted hover:text-fg">
              {t("All")}
            </Link>
          </CardHeader>
          <CardContent className="pt-3">
            {(historyRes.data ?? []).length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">{t("Rooms you've joined will appear here.")}</p>
            ) : (
              <ul className="space-y-1">
                {(historyRes.data ?? []).map((h) => (
                  <li key={h.id}>
                    <Link href={h.room_code ? `/join/${h.room_code}` : "/rooms"} className="block rounded-xl p-2 transition-colors hover:bg-fg/5">
                      <p className="truncate text-sm font-medium">{h.room_name}</p>
                      <p className="truncate text-xs text-muted">
                        {h.last_video_title ? `${h.last_video_title} · ` : ""}
                        {timeAgo(h.joined_at)}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-muted" aria-hidden /> {t("Recent activity")}
            </CardTitle>
            <Link href="/notifications" className="text-[13px] text-muted hover:text-fg">
              {t("All")}
            </Link>
          </CardHeader>
          <CardContent className="pt-3">
            {(notifRes.data ?? []).length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">
                <Bell className="mx-auto mb-2 h-4 w-4" aria-hidden />
                {t("Nothing yet.")}
              </p>
            ) : (
              <ul className="space-y-3">
                {(notifRes.data ?? []).map((n) => (
                  <li key={n.id} className="flex gap-2.5 text-sm">
                    <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${n.read_at ? "bg-zinc-700" : "bg-accent"}`} aria-hidden />
                    <div className="min-w-0">
                      <p className="line-clamp-2">{n.title}</p>
                      <p className="text-xs text-muted">{timeAgo(n.created_at)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
