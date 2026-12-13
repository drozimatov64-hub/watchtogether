"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Globe } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { setLocaleAction } from "@/app/actions/prefs";
import { useLocale, useT } from "@/lib/i18n/client";
import { LOCALES, LOCALE_LABEL, type Locale } from "@/lib/i18n/core";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({ className }: { className?: string }) {
  const locale = useLocale();
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();

  const choose = (l: Locale) => {
    if (l === locale) return;
    start(async () => {
      await setLocaleAction(l);
      router.refresh();
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("Language")}
        className={cn(
          "glass-pill inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-fg transition-transform hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
          pending && "opacity-70",
          className,
        )}
      >
        <Globe className="h-4 w-4" aria-hidden />
        {LOCALE_LABEL[locale].short}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[10rem]">
        {LOCALES.map((l) => (
          <DropdownMenuItem key={l} onSelect={() => choose(l)} className="justify-between">
            <span>{LOCALE_LABEL[l].name}</span>
            {l === locale && <Check className="h-4 w-4 text-accent-light" aria-hidden />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
