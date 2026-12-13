"use client";
import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import { THEME_COOKIE } from "@/lib/i18n/core";

type Effective = "light" | "dark";

function readEffective(): Effective {
  const t = document.documentElement.dataset.theme;
  if (t === "light" || t === "dark") return t;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

/** Tracks the effective theme so other components (e.g. the toaster) can follow it. */
export function useEffectiveTheme(): Effective {
  const [theme, setTheme] = useState<Effective>("dark");
  useEffect(() => {
    const update = () => setTheme(readEffective());
    update();
    const mo = new MutationObserver(update);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    mq.addEventListener("change", update);
    return () => {
      mo.disconnect();
      mq.removeEventListener("change", update);
    };
  }, []);
  return theme;
}

export function ThemeToggle({ className }: { className?: string }) {
  const t = useT();
  const theme = useEffectiveTheme();

  const toggle = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      const next: Effective = readEffective() === "dark" ? "light" : "dark";
      const root = document.documentElement;
      const apply = () => {
        root.dataset.theme = next;
        document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
      };
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const rect = e.currentTarget.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      type VT = { ready: Promise<void> };
      const doc = document as Document & { startViewTransition?: (cb: () => void) => VT };
      if (!reduce && doc.startViewTransition) {
        const vt = doc.startViewTransition(() => flushSync(apply));
        vt.ready.then(() => {
          root.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
            { duration: 650, easing: "cubic-bezier(.22,.7,.2,1)", pseudoElement: "::view-transition-new(root)" },
          );
        });
      } else {
        root.classList.add("theme-anim");
        apply();
        window.setTimeout(() => root.classList.remove("theme-anim"), 500);
      }
    },
    [],
  );

  const isDark = theme === "dark";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? t("Switch to light mode") : t("Switch to dark mode")}
      title={isDark ? t("Light mode") : t("Dark mode")}
      className={cn(
        "glass-pill relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-full text-fg transition-transform hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        className,
      )}
    >
      <Sun aria-hidden className={cn("absolute h-[18px] w-[18px] transition-all duration-500", isDark ? "rotate-90 scale-0 opacity-0" : "rotate-0 scale-100 opacity-100")} />
      <Moon aria-hidden className={cn("absolute h-[18px] w-[18px] transition-all duration-500", isDark ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-0 opacity-0")} />
    </button>
  );
}
