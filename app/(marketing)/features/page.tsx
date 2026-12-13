import type { Metadata } from "next";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { FEATURES, SOURCES } from "@/lib/site-content";
import { cn } from "@/lib/utils";
import { getT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Features" };

const SYNC_RULES = [
  "The host controls playback by default",
  "Pause, resume and seek reach everyone",
  "Late joiners sync to the live position",
  "Reconnecting users recover the latest state",
  "Drift is measured and corrected automatically",
  "Unsupported controls degrade gracefully",
];

export default async function FeaturesPage() {
  const t = await getT();
  return (
    <div className="cinematic">
      <div className="mx-auto max-w-6xl px-5 py-20">
        <div className="mx-auto max-w-2xl text-center">
          <h1 className="text-balance text-4xl font-semibold tracking-tight sm:text-5xl">{t("Built for watching together")}</h1>
          <p className="mt-5 text-muted">{t("Precise synchronization, real-time social features and safe-by-default room controls.")}</p>
        </div>

        <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <div key={t(f.title)} className="rounded-2xl border border-line bg-card p-6">
              <f.icon className="h-5 w-5 text-accent-light" aria-hidden />
              <h2 className="mt-4 text-[15px] font-semibold">{t(f.title)}</h2>
              <p className="mt-2 text-[13px] leading-relaxed text-muted">{t(f.body)}</p>
            </div>
          ))}
        </div>

        <div className="mt-20 grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-line bg-card p-8">
            <h2 className="text-xl font-semibold">{t("How synchronization works")}</h2>
            <p className="mt-3 text-sm text-muted">
              {t("Each room has one authoritative playback state held on the server. Browsers don't trust each other's events. They follow the server, estimate the clock offset to it, and correct drift by nudging playback speed")}
              for small gaps or seeking for large ones.
            </p>
            <ul className="mt-6 space-y-3">
              {SYNC_RULES.map((r) => (
                <li key={t(r)} className="flex gap-3 text-sm">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden /> {t(r)}
                </li>
              ))}
            </ul>
          </section>

          <section id="sources" className="rounded-2xl border border-line bg-card p-8">
            <h2 className="text-xl font-semibold">{t("Supported video sources")}</h2>
            <ul className="mt-6 space-y-4">
              {SOURCES.supported.map((s) => (
                <li key={s.name} className="flex gap-3">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
                  <div>
                    <p className="text-sm font-medium">{t(s.name)}</p>
                    <p className="text-[13px] text-muted">{t(s.note)}</p>
                  </div>
                </li>
              ))}
              {SOURCES.unsupported.map((s) => (
                <li key={s.name} className="flex gap-3">
                  <X className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden />
                  <div>
                    <p className="text-sm font-medium">{t(s.name)}</p>
                    <p className="text-[13px] text-muted">{t(s.note)}</p>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-[13px] text-muted">
              {t("Third-party players don't all expose identical controls. When a source can't be controlled in a given way, WatchTogether tells you instead of pretending.")}
            </p>
          </section>
        </div>

        <div className="mt-16 text-center">
          <Link href="/register" className={cn(buttonVariants({ size: "lg" }), "shadow-glow")}>
            {t("Start Watching Together")}
          </Link>
        </div>
      </div>
    </div>
  );
}
