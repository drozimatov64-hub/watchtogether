"use client";
import { useT } from "@/lib/i18n/client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { toast } from "@/lib/toast";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export function NotificationBell({ userId, initialUnread }: { userId: string; initialUnread: number }) {
  const t = useT();
  const [unread, setUnread] = useState(initialUnread);

  useEffect(() => {
    const supabase = supabaseBrowser();
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, (payload: { new: Record<string, unknown> }) => {
        setUnread((n) => n + 1);
        const row = payload.new as { title: string; body: string };
        toast(row.title, { description: row.body || undefined });
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, async () => {
        const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
        setUnread(count ?? 0);
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  return (
    <Link
      href="/notifications"
      aria-label={unread > 0 ? t("Notifications, {n} unread", { n: unread }) : t("Notifications")}
      className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted transition-colors hover:bg-fg/5 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <Bell className="h-[18px] w-[18px]" />
      {unread > 0 && (
        <span className={cn("absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white")}>{unread > 9 ? "9+" : unread}</span>
      )}
    </Link>
  );
}
