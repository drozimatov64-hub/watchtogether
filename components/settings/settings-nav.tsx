"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";

const TABS = [
  { href: "/settings", label: "Profile" },
  { href: "/settings/account", label: "Account" },
  { href: "/settings/privacy", label: "Privacy" },
  { href: "/settings/audio", label: "Audio" },
];

export function SettingsNav() {
  const t = useT();
  const pathname = usePathname();
  return (
    <nav aria-label={t("Settings")} className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-1">
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={pathname === tab.href ? "page" : undefined}
          className={cn(
            "flex-1 whitespace-nowrap rounded-lg px-4 py-2 text-center text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
            pathname === tab.href ? "bg-card text-fg shadow-sm" : "text-muted hover:text-fg",
          )}
        >
          {t(tab.label)}
        </Link>
      ))}
    </nav>
  );
}
