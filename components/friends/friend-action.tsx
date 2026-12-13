"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Clock, UserPlus } from "lucide-react";
import { toast } from "@/lib/toast";
import { respondFriendRequestAction, sendFriendRequestAction } from "@/app/actions/friends";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";

export function FriendAction({ username, status, friendshipId }: { username: string; status: "none" | "friends" | "sent" | "received"; friendshipId?: string }) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (status === "friends")
    return (
      <Badge variant="success">
        <Check className="h-3 w-3" aria-hidden /> {t("Friends")}
      </Badge>
    );
  if (status === "sent")
    return (
      <Badge>
        <Clock className="h-3 w-3" aria-hidden /> {t("Request sent")}
      </Badge>
    );
  return (
    <Button
      loading={busy}
      onClick={async () => {
        setBusy(true);
        const res = status === "received" && friendshipId ? await respondFriendRequestAction(friendshipId, true) : await sendFriendRequestAction(username);
        setBusy(false);
        if (res.ok) toast.success(res.message ?? "Done");
        else toast.error(res.error ?? "Something went wrong");
        router.refresh();
      }}
    >
      <UserPlus className="h-4 w-4" /> {status === "received" ? t("Accept request") : t("Add friend")}
    </Button>
  );
}
