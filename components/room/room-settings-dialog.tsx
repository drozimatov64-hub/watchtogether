"use client";
import { useEffect, useState } from "react";
import { Lock, LockOpen } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { RoomView } from "@/lib/shared/protocol";
import type { useRoom } from "@/hooks/use-room";
import { useT } from "@/lib/i18n/client";

type Actions = ReturnType<typeof useRoom>["actions"];

export function RoomSettingsDialog({ open, onOpenChange, room, actions, onEnded }: { open: boolean; onOpenChange: (o: boolean) => void; room: RoomView; actions: Actions; onEnded: () => void }) {
  const t = useT();
  const [name, setName] = useState(room.name);
  const [description, setDescription] = useState(room.description);
  const [max, setMax] = useState(room.maxParticipants);
  const [saving, setSaving] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);

  useEffect(() => {
    if (open) {
      setName(room.name);
      setDescription(room.description);
      setMax(room.maxParticipants);
    }
  }, [open, room]);

  async function save() {
    if (!name.trim()) return toast.error(t("Give the room a name."));
    setSaving(true);
    const res = await actions.updateRoom({ name: name.trim(), description: description.trim(), maxParticipants: max });
    setSaving(false);
    if (res.ok) {
      toast.success(t("Room updated"));
      onOpenChange(false);
    } else toast.error(res.message);
  }

  async function toggle(key: "membersCanChat" | "membersCanReact" | "membersCanControlPlayback", value: boolean) {
    const res = await actions.updateRoom({ [key]: value });
    if (!res.ok) toast.error(res.message);
  }

  const perms = [
    ["membersCanControlPlayback", "Members can control playback", "Play, pause, seek and change the video"],
    ["membersCanChat", "Members can chat", ""],
    ["membersCanReact", "Members can send reactions", ""],
  ] as const;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("Room settings")}</DialogTitle>
            <DialogDescription>{t("Only you, as host, can change these.")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="rs-name">{t("Name")}</Label>
              <Input id="rs-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
            </div>
            <div>
              <Label htmlFor="rs-desc">{t("Description")}</Label>
              <Textarea id="rs-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} />
            </div>
            <div>
              <Label htmlFor="rs-max">{t("Max participants")}</Label>
              <Input id="rs-max" type="number" min={2} max={50} value={max} onChange={(e) => setMax(Math.min(50, Math.max(2, Number(e.target.value) || 2)))} />
            </div>
            <Button className="w-full" onClick={save} loading={saving}>
              {t("Save details")}
            </Button>

            <div className="divide-y divide-line rounded-xl border border-line px-4">
              {perms.map(([key, label, hint]) => (
                <div key={key} className="flex items-center justify-between gap-4 py-3">
                  <div>
                    <Label htmlFor={`rs-${key}`} className="mb-0 text-sm">{t(label)}</Label>
                    {hint && <p className="text-xs text-muted">{t(hint)}</p>}
                  </div>
                  <Switch id={`rs-${key}`} checked={room[key]} onCheckedChange={(v) => void toggle(key, v)} />
                </div>
              ))}
            </div>

            <Button variant="secondary" className="w-full" onClick={async () => { const res = await actions.setLocked(!room.isLocked); if (!res.ok) toast.error(res.message); else toast.success(room.isLocked ? t("Room unlocked") : t("Room locked: nobody new can join")); }}>
              {room.isLocked ? <LockOpen className="h-4 w-4" /> : <Lock className="h-4 w-4" />} {room.isLocked ? t("Unlock room") : t("Lock room (no new joins)")}
            </Button>
            <Button variant="danger" className="w-full" onClick={() => setConfirmEnd(true)}>
              {t("End room for everyone")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmEnd}
        onOpenChange={setConfirmEnd}
        title={t("End this room?")}
        description={t("Everyone will be removed and the room can't be reopened.")}
        confirmLabel={t("End room")}
        onConfirm={async () => {
          const res = await actions.endRoom();
          if (!res.ok) toast.error(res.message);
          else {
            onOpenChange(false);
            onEnded();
          }
        }}
      />
    </>
  );
}
