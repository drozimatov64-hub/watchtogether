import Link from "next/link";
import { Check, ChevronDown, Quote, X } from "lucide-react";
import { RoomPreview } from "@/components/marketing/room-preview";
import { Reveal } from "@/components/marketing/reveal";
import { buttonVariants } from "@/components/ui/button";
import { FAQ, FEATURES, SOURCES, STEPS, TESTIMONIALS, USE_CASES } from "@/lib/site-content";
import { cn } from "@/lib/utils";
import { getT } from "@/lib/i18n/server";

export default async function HomePage() {
  const t = await getT();
  return (
    <>
      {/* Hero */}
      <section className="cinematic relative overflow-hidden">
        <div className="mx-auto max-w-6xl px-5 pb-16 pt-20 sm:pt-28">
          <Reveal className="mx-auto max-w-3xl text-center">
            <p className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 px-3.5 py-1.5 text-xs text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden /> {t("Real-time watch parties for everyone")}
            </p>
            <h1 className="text-balance text-4xl font-semibold tracking-tight sm:text-6xl sm:leading-[1.05]">
              {t("Different places.")}
              <br />
              <span className="bg-gradient-to-r from-accent-light to-accent bg-clip-text text-transparent">{t("One screen. Together.")}</span>
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-pretty text-base text-muted sm:text-lg">
              {t("Watch videos in sync with the people you care about, chat live, talk over voice and react in the moment. No installs, just a link.")}
            </p>
            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/register" className={cn(buttonVariants({ size: "lg" }), "w-full shadow-glow sm:w-auto")}>
                {t("Start Watching Together")}
              </Link>
              <Link href="/features" className={cn(buttonVariants({ variant: "secondary", size: "lg" }), "w-full sm:w-auto")}>
                {t("Explore Features")}
              </Link>
            </div>
          </Reveal>
          <Reveal delay={0.15} className="mx-auto mt-16 max-w-5xl">
            <RoomPreview />
            <p className="mt-3 text-center text-xs text-muted">{t("Interactive preview. Create a room to watch with real people.")}</p>
          </Reveal>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-6xl px-5 py-24">
        <SectionHead eyebrow="Features" title={t("Everything a watch party needs")} body="Built around one idea: nobody should have to count down “3, 2, 1, play” ever again." />
        <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f, i) => (
            <Reveal key={t(f.title)} delay={(i % 4) * 0.05} className="bg-card p-6 transition-colors hover:bg-surface">
              <f.icon className="h-5 w-5 text-accent-light" aria-hidden />
              <h3 className="mt-4 text-[15px] font-semibold">{t(f.title)}</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-muted">{t(f.body)}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="border-y border-line/70 bg-surface/40">
        <div className="mx-auto max-w-6xl px-5 py-24">
          <SectionHead eyebrow="How it works" title={t("From idea to playing in under a minute")} />
          <ol className="mt-14 grid gap-6 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <Reveal as="li" key={s.n} delay={i * 0.08} className="rounded-2xl border border-line bg-card p-6">
                <span className="font-mono text-xs text-accent-light">{s.n}</span>
                <h3 className="mt-3 text-lg font-semibold">{t(s.title)}</h3>
                <p className="mt-2 text-sm text-muted">{t(s.body)}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* Sources */}
      <section id="sources" className="mx-auto max-w-6xl px-5 py-24">
        <SectionHead eyebrow="Video sources" title={t("Honest about what works")} body="We only support sources that can be synchronized properly and legitimately." />
        <div className="mt-14 grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-line bg-card p-6">
            <h3 className="text-sm font-semibold text-success">{t("Supported")}</h3>
            <ul className="mt-4 space-y-4">
              {SOURCES.supported.map((s) => (
                <li key={s.name} className="flex gap-3">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
                  <div>
                    <p className="text-sm font-medium">{t(s.name)}</p>
                    <p className="text-[13px] text-muted">{t(s.note)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-line bg-card p-6">
            <h3 className="text-sm font-semibold text-danger">{t("Not supported")}</h3>
            <ul className="mt-4 space-y-4">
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
            <p className="mt-6 text-[13px] text-muted">{t("WatchTogether never bypasses DRM, scrapes protected services or downloads copyrighted streams.")}</p>
          </div>
        </div>
      </section>

      {/* Use cases / testimonials */}
      <section className="border-y border-line/70 bg-surface/40">
        <div className="mx-auto max-w-6xl px-5 py-24">
          <SectionHead eyebrow={TESTIMONIALS.length ? "Testimonials" : "Made for"} title={TESTIMONIALS.length ? "What people say" : "Moments worth sharing"} />
          {TESTIMONIALS.length > 0 ? (
            <div className="mt-14 grid gap-6 md:grid-cols-3">
              {TESTIMONIALS.map((tm) => (
                <figure key={tm.name} className="rounded-2xl border border-line bg-card p-6">
                  <Quote className="h-5 w-5 text-accent-light" aria-hidden />
                  <blockquote className="mt-4 text-sm leading-relaxed">{tm.quote}</blockquote>
                  <figcaption className="mt-5 text-[13px] text-muted">
                    {tm.name}, {tm.role}
                  </figcaption>
                </figure>
              ))}
            </div>
          ) : (
            <div className="mt-14 grid gap-6 md:grid-cols-3">
              {USE_CASES.map((u, i) => (
                <Reveal key={t(u.title)} delay={i * 0.08} className="rounded-2xl border border-line bg-card p-6">
                  <u.icon className="h-5 w-5 text-accent-light" aria-hidden />
                  <h3 className="mt-4 text-[15px] font-semibold">{t(u.title)}</h3>
                  <p className="mt-2 text-sm text-muted">{t(u.body)}</p>
                </Reveal>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl px-5 py-24">
        <SectionHead eyebrow="FAQ" title={t("Questions, answered")} />
        <div className="mt-12 divide-y divide-line rounded-2xl border border-line bg-card">
          {FAQ.map((f) => (
            <details key={t(f.q)} className="group p-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                {t(f.q)}
                <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-muted">{t(f.a)}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-5 pb-24">
        <div className="cinematic relative overflow-hidden rounded-3xl border border-line bg-card px-6 py-16 text-center">
          <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{t("Your next movie night starts here")}</h2>
          <p className="mx-auto mt-4 max-w-md text-muted">{t("Create a room in seconds and send the link.")}</p>
          <Link href="/register" className={cn(buttonVariants({ size: "lg" }), "mt-8 shadow-glow")}>
            {t("Start Watching Together")}
          </Link>
        </div>
      </section>
    </>
  );
}

async function SectionHead({ eyebrow, title, body }: { eyebrow: string; title: string; body?: string }) {
  const t = await getT();
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-xs font-medium uppercase tracking-[0.18em] text-accent-light">{t(eyebrow)}</p>
      <h2 className="mt-3 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">{t(title)}</h2>
      {body && <p className="mt-4 text-pretty text-muted">{t(body)}</p>}
    </div>
  );
}
