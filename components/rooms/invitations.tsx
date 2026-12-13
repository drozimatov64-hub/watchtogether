"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { respondInvitationAction } from "@/app/actions/rooms";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { timeAgo } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";

export interface InvitationItem {
  id: string;
  created_at: string;
  roomName: string;
  inviterName: string;
  inviterAvatar: string | null;
}

export function InvitationList({ items }: { items: InvitationItem[] }) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  async function respond(id: string, accept: boolean) {
    setBusy(id);
    const res = await respondInvitationAction(id, accept);
    setBusy(null);
    if (!res.ok) {
      toast.error(res.error ?? "Something went wrong.");
      setHidden((h) => new Set(h).add(id));
      router.refresh();
      return;
    }
    if (accept && res.roomId) router.push(`/room/${res.roomId}`);
    else {
      setHidden((h) => new Set(h).add(id));
      router.refresh();
    }
  }

  return (
    <ul className="divide-y divide-line">
      {items
        .filter((i) => !hidden.has(i.id))
        .map((i) => (
          <li key={i.id} className="flex items-center gap-3 py-3">
            <Avatar name={i.inviterName} src={i.inviterAvatar} size={36} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm">
                <span className="font-medium">{i.inviterName}</span> invited you to <span className="font-medium">{i.roomName}</span>
              </p>
              <p className="text-xs text-muted">{timeAgo(i.created_at)}</p>
            </div>
            <Button size="sm" loading={busy === i.id} onClick={() => respond(i.id, true)}>
              {t("Join")}
            </Button>
            <Button size="sm" variant="ghost" disabled={busy === i.id} onClick={() => respond(i.id, false)}>
              {t("Decline")}
            </Button>
          </li>
        ))}
    </ul>
  );
}
