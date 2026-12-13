"use client";
import { Toaster as Sonner } from "sonner";

export function Toaster() {
  return (
    <Sonner
      theme="dark"
      position="top-center"
      toastOptions={{
        classNames: {
          toast: "glass-strong !text-fg !rounded-2xl",
          description: "!text-muted",
        },
      }}
    />
  );
}
