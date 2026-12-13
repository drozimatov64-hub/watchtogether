"use client";
import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { usePresence } from "@/components/providers/presence";
import { useT } from "@/lib/i18n/client";

export interface FriendLite {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export function FriendsOnline({ friends }: { friends: FriendLite[] }) {
  const t = useT();
  const { online } = usePresence();
  const on = friends.filter((f) => online.has(f.id));
  if (on.length === 0) return <p className="py-6 text-center text-sm text-muted">{t("None of your friends are online right now.")}</p>;
  return (
    <ul className="space-y-1">
      {on.map((f) => (
        <li key={f.id}>
          <Link href={`/profile/${f.username}`} className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-fg/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <Avatar name={f.display_name} src={f.avatar_url} size={34} online />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{f.display_name}</p>
              <p className="truncate text-xs text-muted">@{f.username}</p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
