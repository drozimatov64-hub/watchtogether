import type { Metadata } from "next";
import { PrefSwitches } from "@/components/settings/pref-switches";
import { ProfileForm } from "@/components/settings/profile-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { updateNotificationPrefsAction } from "@/app/actions/settings";
import { getMyProfile, requireUser } from "@/lib/server/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const t = await getT();
  const user = await requireUser();
  const profile = await getMyProfile();
  const supabase = await supabaseServer();
  const { data: prefs } = await supabase.from("notification_preferences").select("friend_requests, room_invitations, friend_activity, room_updates, account_events").eq("user_id", user.id).maybeSingle();

  return (
    <>
      <ProfileForm displayName={profile?.display_name ?? ""} bio={profile?.bio ?? ""} avatarUrl={profile?.avatar_url ?? null} username={profile?.username ?? ""} />
      <Card>
        <CardHeader>
          <CardTitle>{t("Notifications")}</CardTitle>
        </CardHeader>
        <CardContent className="pt-5">
          <PrefSwitches
            initial={{
              friend_requests: prefs?.friend_requests ?? true,
              room_invitations: prefs?.room_invitations ?? true,
              friend_activity: prefs?.friend_activity ?? true,
              room_updates: prefs?.room_updates ?? true,
              account_events: prefs?.account_events ?? true,
            }}
            rows={[
              { key: "friend_requests", label: "Friend requests", hint: "When someone sends or accepts a request" },
              { key: "room_invitations", label: "Room invitations", hint: "When a friend invites you to a room" },
              { key: "friend_activity", label: "Friend activity", hint: "When a friend joins a public room" },
              { key: "room_updates", label: "Room updates", hint: "Changes in rooms you belong to" },
              { key: "account_events", label: "Account events", hint: "Security and account notices" },
            ]}
            onSave={updateNotificationPrefsAction}
          />
        </CardContent>
      </Card>
    </>
  );
}
