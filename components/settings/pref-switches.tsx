"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Label } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

export interface SwitchRow {
  key: string;
  label: string;
  hint?: string;
}

/** A list of switches that saves optimistically through `onSave` and rolls back on failure. */
export function PrefSwitches({ rows, initial, onSave }: { rows: SwitchRow[]; initial: Record<string, boolean>; onSave: (next: Record<string, boolean>) => Promise<{ ok?: boolean; error?: string; message?: string }> }) {
  const [values, setValues] = useState(initial);
  return (
    <ul className="divide-y divide-line">
      {rows.map((r) => (
        <li key={r.key} className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
          <div>
            <Label htmlFor={`pref-${r.key}`} className="mb-0 text-sm">
              {r.label}
            </Label>
            {r.hint && <p className="mt-0.5 text-xs text-muted">{r.hint}</p>}
          </div>
          <Switch
            id={`pref-${r.key}`}
            checked={values[r.key]}
            onCheckedChange={async (checked) => {
              const prev = values;
              const next = { ...values, [r.key]: checked };
              setValues(next);
              const res = await onSave(next);
              if (res.ok) toast.success(res.message ?? "Saved");
              else {
                setValues(prev);
                toast.error(res.error ?? "Couldn't save");
              }
            }}
          />
        </li>
      ))}
    </ul>
  );
}
