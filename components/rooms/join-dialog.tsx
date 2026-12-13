"use client";
import { useState } from "react";
import { LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { JoinForm } from "./join-form";
import { useT } from "@/lib/i18n/client";

export function JoinDialog({ variant = "secondary" }: { variant?: "secondary" | "outline" | "primary" }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant}>
          <LogIn className="h-4 w-4" /> {t("Join room")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Join a room")}</DialogTitle>
          <DialogDescription>{t("Paste a room code or an invite link.")}</DialogDescription>
        </DialogHeader>
        <JoinForm autoFocus />
      </DialogContent>
    </Dialog>
  );
}
