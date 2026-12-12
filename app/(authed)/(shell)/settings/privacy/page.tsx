import type { Metadata } from "next";
import { PrivacyForm } from "@/components/settings/privacy-form";
import { getMyProfile } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Privacy settings" };
export const dynamic = "force-dynamic";

export default async function PrivacyPage() {
  const profile = await getMyProfile();
  return <PrivacyForm showOnlineStatus={profile?.show_online_status ?? true} allowFriendRequests={profile?.allow_friend_requests ?? true} profileVisibility={(profile?.profile_visibility as "public" | "friends") ?? "public"} />;
}
