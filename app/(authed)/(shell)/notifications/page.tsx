import type { Metadata } from "next";
import { NotificationList, type NotificationItem } from "@/components/layout/notification-list";
import { PageHeader } from "@/components/layout/page-header";
import { supabaseServer } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const t = await getT();
  const supabase = await supabaseServer();
  const { data } = await supabase.from("notifications").select("id, kind, title, body, data, read_at, created_at").order("created_at", { ascending: false }).limit(100);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("Notifications")} description={t("Manage which ones you get in Settings.")} />
      <NotificationList initial={(data ?? []) as NotificationItem[]} />
    </div>
  );
}
