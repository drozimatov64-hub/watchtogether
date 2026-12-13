import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { PwaRegister } from "@/components/pwa-register";
import { Toaster } from "@/components/ui/sonner";
import { I18nProvider } from "@/lib/i18n/client";
import { dictFor } from "@/lib/i18n/dicts";
import { getLocale, getT, getTheme } from "@/lib/i18n/server";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: { default: `WatchTogether: ${t("Different places. One screen. Together.")}`, template: "%s | WatchTogether" },
    description: t("Watch videos in perfect sync with friends, chat and talk in real time. Private rooms, host controls, no installs."),
    applicationName: "WatchTogether",
    metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
    openGraph: { title: "WatchTogether", description: t("Different places. One screen. Together."), type: "website" },
    icons: { icon: "/icon.svg", apple: "/icons/apple-touch-icon.png" },
    appleWebApp: { capable: true, title: "WatchTogether", statusBarStyle: "black-translucent" },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#070812" },
    { media: "(prefers-color-scheme: light)", color: "#EEF0FB" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [locale, theme] = await Promise.all([getLocale(), getTheme()]);
  return (
    <html lang={locale} data-theme={theme} suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body style={{ fontFamily: "var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif" }}>
        <I18nProvider locale={locale} dict={dictFor(locale)}>
          {children}
          <Toaster />
          <PwaRegister />
        </I18nProvider>
      </body>
    </html>
  );
}
