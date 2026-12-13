"use client";
import { useTransition } from "react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";

export function RowAction({ label, confirm, run, variant = "secondary" }: { label: string; confirm: string; run: () => Promise<{ ok: boolean; error?: string }>; variant?: "secondary" | "danger" }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant={variant}
      loading={pending}
      onClick={() => {
        if (!window.confirm(confirm)) return;
        start(async () => {
          const r = await run();
          if (r.ok) toast.success("Done");
          else toast.error(r.error ?? "Failed");
        });
      }}
    >
      {label}
    </Button>
  );
}
