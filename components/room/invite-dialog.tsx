"use client";
import { useEffect, useState } from "react";
import { Check, Copy, Send } from "lucide-react";
import { toast } from "@/lib/toast";
import { inviteFriendsAction } from "@/app/actions/rooms";
import { usePresence } from "@/components/providers/presence";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { FriendLite } from "@/components/friends/friends-online";
import { useT } from "@/lib/i18n/client";

export function InviteDialog({ open, onOpenChange, roomId, code, roomName }: { open: boolean; onOpenChange: (o: boolean) => void; roomId: string; code: string; roomName: string }) {
  const t = useT();
  const { online } = usePresence();
  const [friends, setFriends] = useState<FriendLite[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState<"link" | "code" | null>(null);
  const link = typeof window === "undefined" ? "" : `${window.location.origin}/join/${code}`;

  useEffect(() => {
    if (!open || friends) return;
    (async () => {
      const supabase = supabaseBrowser();
      const { data: rows } = await supabase.from("friendships").select("requester_id, addressee_id").eq("status", "accepted");
      const { data: me } = await supabase.auth.getUser();
      const ids = (rows ?? []).map((r: { requester_id: string; addressee_id: string }) => (r.requester_id === me.user?.id ? r.addressee_id : r.requester_id));
      if (!ids.length) return setFriends([]);
      const { data: profiles } = await supabase.from("profiles").select("id, username, display_name, avatar_url").in("id", ids);
      setFriends((profiles ?? []) as FriendLite[]);
    })().catch(() => setFriends([]));
  }, [open, friends]);

  async function copy(kind: "link" | "code") {
    try {
      await navigator.clipboard.writeText(kind === "link" ? link : code);
      setCopied(kind);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      toast.error(t("Couldn't copy. Select the text and copy it manually."));
    }
  }

  async function send() {
    setSending(true);
    const res = await inviteFriendsAction(roomId, [...picked]);
    setSending(false);
    if (res.ok) {
      toast.success(res.invited === 1 ? t("Invitation sent") : t("{n} invitations sent", { n: res.invited }));
      setPicked(new Set());
      onOpenChange(false);
    } else toast.error(res.error ?? "Couldn't send invitations.");
  }

  const sorted = [...(friends ?? [])].sort((a, b) => Number(online.has(b.id)) - Number(online.has(a.id)));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Invite to {roomName}</DialogTitle>
          <DialogDescription>{t("Share the link, or invite friends directly.")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <div className="flex gap-2">
              <Input readOnly value={link} aria-label={t("Invite link")} onFocus={(e) => e.currentTarget.select()} />
              <Button variant="secondary" onClick={() => copy("link")} aria-label={t("Copy invite link")}>
                {copied === "link" ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
            <p className="mt-2 text-xs text-muted">
              Or share the room code{" "}
              <button onClick={() => copy("code")} className="rounded-md bg-surface px-1.5 py-0.5 font-mono text-[13px] tracking-wider text-fg hover:bg-fg/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                {code}
              </button>{" "}
              {copied === "code" && <span className="text-success">copied</span>}
            </p>
          </div>

          <div>
            <p className="mb-2 text-[13px] font-medium">{t("Friends")}</p>
            {friends === null ? (
              <p className="py-4 text-center text-sm text-muted">{t("Loading…")}</p>
            ) : friends.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted">{t("No friends to invite yet. Add some on the Friends page.")}</p>
            ) : (
              <ul className="max-h-56 space-y-0.5 overflow-y-auto rounded-xl border border-line p-1">
                {sorted.map((f) => {
                  const on = picked.has(f.id);
                  return (
                    <li key={f.id}>
                      <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-fg/5">
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() =>
                            setPicked((p) => {
                              const n = new Set(p);
                              if (on) n.delete(f.id);
                              else n.add(f.id);
                              return n;
                            })
                          }
                          className="h-4 w-4 accent-[rgb(var(--c-accent))]"
                        />
                        <Avatar name={f.display_name} src={f.avatar_url} size={30} online={online.has(f.id)} />
                        <span className="min-w-0 flex-1 truncate text-sm">{f.display_name}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
            <Button className="mt-3 w-full" disabled={picked.size === 0} loading={sending} onClick={send}>
              <Send className="h-4 w-4" /> Send invitation{picked.size > 1 ? "s" : ""}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
