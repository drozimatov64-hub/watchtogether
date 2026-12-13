"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Search, UserMinus, UserPlus, Users, X } from "lucide-react";
import { toast } from "@/lib/toast";
import { removeFriendAction, respondFriendRequestAction, sendFriendRequestAction } from "@/app/actions/friends";
import { usePresence } from "@/components/providers/presence";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import type { FriendLite } from "./friends-online";
import { useT } from "@/lib/i18n/client";

interface Item {
  friendshipId: string;
  profile: FriendLite;
}

export function FriendsManager({ friends, incoming, outgoing }: { friends: Item[]; incoming: Item[]; outgoing: Item[] }) {
  const t = useT();
  const router = useRouter();
  const { online } = usePresence();
  const [username, setUsername] = useState("");
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Item | null>(null);
  const [filter, setFilter] = useState("");

  function send(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim()) return;
    startTransition(async () => {
      const res = await sendFriendRequestAction(username);
      if (res.ok) {
        toast.success(res.message ?? "Request sent");
        setUsername("");
        router.refresh();
      } else toast.error(res.error ?? "Couldn't send the request");
    });
  }

  async function respond(item: Item, accept: boolean) {
    setBusy(item.friendshipId);
    const res = await respondFriendRequestAction(item.friendshipId, accept);
    setBusy(null);
    if (res.ok) toast.success(res.message ?? "Done");
    else toast.error(res.error ?? "Something went wrong");
    router.refresh();
  }

  const visible = friends
    .filter((f) => !filter || f.profile.display_name.toLowerCase().includes(filter.toLowerCase()) || f.profile.username.includes(filter.toLowerCase()))
    .sort((a, b) => Number(online.has(b.profile.id)) - Number(online.has(a.profile.id)) || a.profile.display_name.localeCompare(b.profile.display_name));

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{t("Add a friend")}</CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          <form onSubmit={send} className="flex gap-2">
            <label htmlFor="friend-username" className="sr-only">
              {t("Username")}
            </label>
            <Input id="friend-username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder={t("Enter a username, e.g. alexm")} autoCapitalize="none" autoComplete="off" maxLength={21} />
            <Button type="submit" loading={pending} disabled={!username.trim()}>
              <UserPlus className="h-4 w-4" /> {t("Send request")}
            </Button>
          </form>
        </CardContent>
      </Card>

      {incoming.length > 0 && (
        <Card className="border-accent/30">
          <CardHeader>
            <CardTitle>
              Friend requests <Badge variant="accent">{incoming.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            <ul className="divide-y divide-line">
              {incoming.map((i) => (
                <li key={i.friendshipId} className="flex items-center gap-3 py-3">
                  <Avatar name={i.profile.display_name} src={i.profile.avatar_url} size={38} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{i.profile.display_name}</p>
                    <p className="truncate text-xs text-muted">@{i.profile.username}</p>
                  </div>
                  <Button size="sm" loading={busy === i.friendshipId} onClick={() => respond(i, true)}>
                    <Check className="h-4 w-4" /> {t("Accept")}
                  </Button>
                  <Button size="sm" variant="ghost" disabled={busy === i.friendshipId} onClick={() => respond(i, false)}>
                    <X className="h-4 w-4" /> {t("Decline")}
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>
            Friends <span className="ml-1 text-muted">{friends.length}</span>
          </CardTitle>
          {friends.length > 4 && (
            <div className="relative w-44">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden />
              <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t("Filter")} aria-label={t("Filter friends")} className="h-8 pl-8 text-[13px]" />
            </div>
          )}
        </CardHeader>
        <CardContent className="pt-3">
          {friends.length === 0 ? (
            <EmptyState icon={Users} title={t("No friends yet")} description={t("Send a request using a friend's username to watch together.")} className="border-0" />
          ) : (
            <ul className="divide-y divide-line">
              {visible.map((f) => (
                <li key={f.friendshipId} className="flex items-center gap-3 py-3">
                  <Avatar name={f.profile.display_name} src={f.profile.avatar_url} size={38} online={online.has(f.profile.id)} />
                  <Link href={`/profile/${f.profile.username}`} className="min-w-0 flex-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                    <p className="truncate text-sm font-medium">{f.profile.display_name}</p>
                    <p className="truncate text-xs text-muted">
                      @{f.profile.username} · {online.has(f.profile.id) ? t("Online") : t("Offline")}
                    </p>
                  </Link>
                  <Button size="iconSm" variant="ghost" aria-label={t("Remove {name}", { name: f.profile.display_name })} onClick={() => setRemoving(f)}>
                    <UserMinus className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {outgoing.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{t("Sent requests")}</CardTitle>
          </CardHeader>
          <CardContent className="pt-2">
            <ul className="divide-y divide-line">
              {outgoing.map((o) => (
                <li key={o.friendshipId} className="flex items-center gap-3 py-3">
                  <Avatar name={o.profile.display_name} src={o.profile.avatar_url} size={34} />
                  <p className="min-w-0 flex-1 truncate text-sm">
                    {o.profile.display_name} <span className="text-muted">@{o.profile.username}</span>
                  </p>
                  <Badge>{t("Pending")}</Badge>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await removeFriendAction(o.friendshipId);
                      router.refresh();
                    }}
                  >
                    {t("Cancel")}
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={t("Remove friend?")}
        description={t("{name} will be removed from your friends. You can send a new request later.", { name: removing?.profile.display_name ?? t("This person") })}
        confirmLabel={t("Remove")}
        onConfirm={async () => {
          if (!removing) return;
          const res = await removeFriendAction(removing.friendshipId);
          if (res.ok) toast.success(t("Friend removed"));
          else toast.error(res.error ?? "Couldn't remove friend");
          router.refresh();
        }}
      />
    </div>
  );
}
