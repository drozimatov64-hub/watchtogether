import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "About" };

export default async function AboutPage() {
  const t = await getT();
  return (
    <div className="mx-auto max-w-3xl px-5 py-20">
      <h1 className="text-4xl font-semibold tracking-tight">{t("About WatchTogether")}</h1>
      <p className="mt-6 text-lg text-muted">{t("Different places. One screen. Together.")}</p>
      <div className="mt-10 space-y-6 text-[15px] leading-relaxed text-fg/90">
        <p>
          {t("Distance shouldn't mean watching alone. WatchTogether lets friends, families and clubs share a video in perfect sync, with live chat, voice and reactions, so a shared moment feels shared.")}
        </p>
        <p>
          {t("We obsess over three things: synchronization accuracy, real-time performance and security. Playback is server-authoritative, roles are enforced on the server and every database row is protected by row-level security.")}
        </p>
      </div>
      <section id="responsible-use" className="mt-14 rounded-2xl border border-line bg-card p-8">
        <h2 className="text-xl font-semibold">{t("Responsible use")}</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-muted">
          <li>{t("Only share videos you are authorized to share.")}</li>
          <li>{t("WatchTogether does not bypass DRM, scrape protected services or download copyrighted streaming content.")}</li>
          <li>{t("Services such as Netflix and Disney+ are not supported without an authorized integration.")}</li>
          <li>{t("Hosts and moderators can remove disruptive participants and messages.")}</li>
        </ul>
      </section>
    </div>
  );
}
