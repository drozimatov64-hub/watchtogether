"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, DoorOpen, Mail, Trash2, UserPlus } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cn, timeAgo } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";

export interface NotificationItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  data: { roomCode?: string; roomId?: string; userId?: string } | null;
  read_at: string | null;
  created_at: string;
}

const ICONS: Record<string, typeof Bell> = { friend_request: UserPlus, friend_accepted: UserPlus, room_invitation: Mail, friend_joined_room: DoorOpen, room_update: DoorOpen, account: Bell };

export function NotificationList({ initial }: { initial: NotificationItem[] }) {
  const t = useT();
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const unread = items.filter((i) => !i.read_at).length;

  async function markAll() {
    const now = new Date().toISOString();
    const { error } = await supabaseBrowser().from("notifications").update({ read_at: now }).is("read_at", null);
    if (error) return toast.error(t("Couldn't update notifications"));
    setItems((l) => l.map((i) => ({ ...i, read_at: i.read_at ?? now })));
    router.refresh();
  }

  async function open(n: NotificationItem) {
    if (!n.read_at) {
      const now = new Date().toISOString();
      await supabaseBrowser().from("notifications").update({ read_at: now }).eq("id", n.id);
      setItems((l) => l.map((i) => (i.id === n.id ? { ...i, read_at: now } : i)));
    }
    if (n.kind === "friend_request" || n.kind === "friend_accepted") router.push("/friends");
    else if (n.data?.roomCode) router.push(`/join/${n.data.roomCode}`);
  }

  async function remove(id: string) {
    const { error } = await supabaseBrowser().from("notifications").delete().eq("id", id);
    if (error) return toast.error(t("Couldn't delete notification"));
    setItems((l) => l.filter((i) => i.id !== id));
  }

  if (items.length === 0) return <EmptyState icon={Bell} title={t("You're all caught up")} description={t("Friend requests, invitations and room updates will show up here.")} />;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-muted">{unread > 0 ? t("{n} unread", { n: unread }) : t("All read")}</p>
        <Button variant="ghost" size="sm" onClick={markAll} disabled={unread === 0}>
          <CheckCheck className="h-4 w-4" /> {t("Mark all read")}
        </Button>
      </div>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
        {items.map((n) => {
          const Icon = ICONS[n.kind] ?? Bell;
          return (
            <li key={n.id} className={cn("group flex items-start gap-3 p-4 transition-colors hover:bg-fg/[0.02]", !n.read_at && "bg-accent/10")}>
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-muted">
                <Icon className="h-4 w-4" aria-hidden />
              </span>
              <button onClick={() => open(n)} className="min-w-0 flex-1 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                <p className={cn("text-sm", !n.read_at && "font-medium")}>{n.title}</p>
                {n.body && <p className="mt-0.5 text-[13px] text-muted">{n.body}</p>}
                <p className="mt-1 text-xs text-muted">{timeAgo(n.created_at)}</p>
              </button>
              <Button size="iconSm" variant="ghost" aria-label={t("Delete notification")} className="opacity-0 focus-visible:opacity-100 group-hover:opacity-100" onClick={() => remove(n.id)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
