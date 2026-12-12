import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { PwaRegister } from "@/components/pwa-register";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "WatchTogether: Different places. One screen. Together.", template: "%s | WatchTogether" },
  description: "Watch videos in perfect sync with friends, chat and talk in real time. Private rooms, host controls, no installs.",
  applicationName: "WatchTogether",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  openGraph: { title: "WatchTogether", description: "Different places. One screen. Together.", type: "website" },
  icons: { icon: "/icon.svg", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "WatchTogether", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#09090B", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${GeistSans.variable} ${GeistMono.variable}`}>
      <body style={{ fontFamily: "var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif" }}>
        {children}
        <Toaster />
        <PwaRegister />
      </body>
    </html>
  );
}
