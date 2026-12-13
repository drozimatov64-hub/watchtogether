"use client";
import { Toaster as Sonner } from "sonner";
import { useEffectiveTheme } from "@/components/theme-toggle";

export function Toaster() {
  const theme = useEffectiveTheme();
  return (
    <Sonner
      theme={theme}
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
