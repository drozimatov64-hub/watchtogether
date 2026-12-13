"use client";
import { useT } from "@/lib/i18n/client";
import { useState } from "react";
import { Crown, MicOff, MoreVertical, Shield, UserX, Volume2 } from "lucide-react";
import { toast } from "@/lib/toast";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { canActOnMember, type RoomRole } from "@/lib/shared/permissions";
import type { MemberView } from "@/lib/shared/protocol";
import type { useRoom } from "@/hooks/use-room";

type Actions = ReturnType<typeof useRoom>["actions"];
type Pending = { kind: "remove" | "transfer"; member: MemberView } | null;

const ROLE_ORDER: Record<RoomRole, number> = { host: 0, moderator: 1, member: 2 };

export function ParticipantsPanel({ members, selfId, selfRole, actions }: { members: Map<string, MemberView>; selfId: string; selfRole: RoomRole; actions: Actions }) {
  const t = useT();
  const [pending, setPending] = useState<Pending>(null);
  const list = [...members.values()].filter((m) => m.online).sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.displayName.localeCompare(b.displayName));

  async function run(p: Promise<{ ok: boolean } & Partial<{ message: string }>>, success?: string) {
    const res = await p;
    if (!res.ok) toast.error(res.message ?? "That didn't work.");
    else if (success) toast.success(success);
  }

  return (
    <div className="p-3">
      <p className="px-2 pb-2 text-xs text-muted">{t("{count} in this room", { count: list.length })}</p>
      <ul className="space-y-0.5">
        {list.map((m) => {
          const self = m.userId === selfId;
          const canAct = !self && canActOnMember(selfRole, m.role, false);
          return (
            <li key={m.userId} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-fg/[0.03]">
              <Avatar name={m.displayName} src={m.avatarUrl} size={34} online />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {m.displayName}
                  {self && <span className="font-normal text-muted"> (you)</span>}
                </p>
                <p className="flex items-center gap-1.5 text-xs text-muted">
                  {m.role === "host" && (
                    <span className="inline-flex items-center gap-1 text-warn">
                      <Crown className="h-3 w-3" aria-hidden /> {t("Host")}
                    </span>
                  )}
                  {m.role === "moderator" && (
                    <span className="inline-flex items-center gap-1 text-accent">
                      <Shield className="h-3 w-3" aria-hidden /> {t("Moderator")}
                    </span>
                  )}
                  {m.role === "member" && <span>@{m.username}</span>}
                  {m.muted && (
                    <span className="inline-flex items-center gap-1 text-danger">
                      <MicOff className="h-3 w-3" aria-hidden /> {t("Muted")}
                    </span>
                  )}
                </p>
              </div>
              {canAct && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="iconSm" variant="ghost" aria-label={t("Actions for {name}", { name: m.displayName })}>
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => void run(actions.muteMember(m.userId, !m.muted), m.muted ? t("Unmuted") : t("Muted"))}>
                      {m.muted ? <Volume2 className="h-4 w-4" /> : <MicOff className="h-4 w-4" />} {m.muted ? t("Unmute") : t("Mute in chat & voice")}
                    </DropdownMenuItem>
                    {selfRole === "host" && (
                      <>
                        <DropdownMenuItem onSelect={() => void run(actions.setRole(m.userId, m.role === "moderator" ? "member" : "moderator"), m.role === "moderator" ? t("Moderator removed") : t("Promoted to moderator"))}>
                          <Shield className="h-4 w-4" /> {m.role === "moderator" ? t("Remove moderator") : t("Make moderator")}
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setPending({ kind: "transfer", member: m })}>
                          <Crown className="h-4 w-4" /> {t("Make host")}
                        </DropdownMenuItem>
                      </>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem danger onSelect={() => setPending({ kind: "remove", member: m })}>
                      <UserX className="h-4 w-4" /> {t("Remove from room")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={!!pending}
        onOpenChange={(o) => !o && setPending(null)}
        danger={pending?.kind === "remove"}
        title={pending?.kind === "remove" ? t("Remove from room?") : t("Transfer host?")}
        description={
          pending?.kind === "remove"
            ? t("{name} will be removed and won't be able to rejoin this room.", { name: pending.member.displayName })
            : t("{name} will become the host and you'll become a regular member. Only they can undo this.", { name: pending?.member.displayName ?? "" })
        }
        confirmLabel={pending?.kind === "remove" ? t("Remove") : t("Transfer host")}
        onConfirm={async () => {
          if (!pending) return;
          if (pending.kind === "remove") await run(actions.removeMember(pending.member.userId), t("Member removed"));
          else await run(actions.transferHost(pending.member.userId), t("Host transferred"));
        }}
      />
    </div>
  );
}
