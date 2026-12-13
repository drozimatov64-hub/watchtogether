import type { Metadata } from "next";
import Link from "next/link";
import { Clock } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { supabaseServer } from "@/lib/supabase/server";
import { timeAgo } from "@/lib/utils";
import { getT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "History" };
export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  const t = await getT();
  const supabase = await supabaseServer();
  const { data: history } = await supabase.from("room_history").select("id, room_id, room_name, room_code, last_video_title, joined_at, left_at").order("joined_at", { ascending: false }).limit(100);
  const roomIds = (history ?? []).map((h) => h.room_id).filter(Boolean) as string[];
  const { data: rooms } = roomIds.length ? await supabase.from("rooms").select("id, status").in("id", roomIds) : { data: [] as { id: string; status: string }[] };
  const status = new Map((rooms ?? []).map((r) => [r.id, r.status]));

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("Room history")} description={t("Every room you've joined, newest first.")} />
      {(history ?? []).length === 0 ? (
        <EmptyState icon={Clock} title={t("No history yet")} description={t("Rooms you join will be listed here so you can find your way back.")} />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
          {(history ?? []).map((h) => {
            const s = h.room_id ? status.get(h.room_id) : undefined;
            const active = s === "active";
            return (
              <li key={h.id} className="flex items-center gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{h.room_name}</p>
                  <p className="mt-0.5 truncate text-xs text-muted">
                    {h.last_video_title ? `${h.last_video_title} · ` : ""}
                    Joined {timeAgo(h.joined_at)}
                  </p>
                </div>
                {active && h.room_code ? (
                  <Link href={`/join/${h.room_code}`} className={buttonVariants({ size: "sm", variant: "secondary" })}>
                    {t("Rejoin")}
                  </Link>
                ) : (
                  <Badge>{s === undefined ? t("Deleted") : t("Ended")}</Badge>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
