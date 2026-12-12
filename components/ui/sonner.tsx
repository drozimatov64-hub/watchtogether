"use client";
import { Toaster as Sonner } from "sonner";

export function Toaster() {
  return (
    <Sonner
      theme="dark"
      position="bottom-right"
      toastOptions={{
        classNames: {
          toast: "!bg-card !border !border-line !text-fg !rounded-xl !shadow-xl",
          description: "!text-muted",
        },
      }}
    />
  );
}
