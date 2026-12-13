import type { Metadata } from "next";
import { FriendsManager } from "@/components/friends/friends-manager";
import { PageHeader } from "@/components/layout/page-header";
import { requireUser } from "@/lib/server/auth";
import { getFriends } from "@/lib/server/queries";
import { getT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Friends" };
export const dynamic = "force-dynamic";

export default async function FriendsPage() {
  const t = await getT();
  const user = await requireUser();
  const { friends, incoming, outgoing } = await getFriends(user.id);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("Friends")} description={t("See who's online and invite them to your rooms.")} />
      <FriendsManager friends={friends} incoming={incoming} outgoing={outgoing} />
    </div>
  );
}
