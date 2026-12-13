import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { getT } from "@/lib/i18n/server";

export async function MarketingFooter() {
  const t = await getT();
  return (
    <footer className="border-t border-line/70 bg-surface/40">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm text-muted">{t("Different places. One screen. Together.")}</p>
        </div>
        <FooterCol title={t("Product")} links={[[t("Features"), "/features"], [t("Start watching"), "/register"], [t("Sign in"), "/login"]]} />
        <FooterCol title={t("Company")} links={[[t("About"), "/about"], [t("FAQ"), "/#faq"]]} />
        <FooterCol title={t("Legal")} links={[[t("Supported sources"), "/features#sources"], [t("Responsible use"), "/about#responsible-use"]]} />
      </div>
      <div className="border-t border-line/70">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-5 py-5 text-xs text-muted sm:flex-row">
          <p>© {new Date().getFullYear()} WatchTogether. {t("All rights reserved.")}</p>
          <p>
            {t("Built by")}{" "}
            <a href="https://t.me/roz1matoff_me" target="_blank" rel="noopener noreferrer" className="text-fg/80 underline-offset-4 hover:underline">
              @roz1matoff_me
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h4 className="text-[13px] font-medium">{title}</h4>
      <ul className="mt-4 space-y-2.5">
        {links.map(([label, href]) => (
          <li key={label}>
            <Link href={href} className="text-sm text-muted transition-colors hover:text-fg">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
