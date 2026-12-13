import Link from "next/link";
import type { ReactNode } from "react";
import { headers } from "next/headers";
import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { getAdmin } from "@/lib/server/admin";
import { getUser } from "@/lib/server/auth";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: ReactNode }) {
  // /admin/login renders for guests; everything else needs an admin.
  const path = (await headers()).get("x-pathname") ?? "";
  const isLogin = path.startsWith("/admin/login");
  if (isLogin) return <>{children}</>;
  const user = await getUser();
  if (!user) {
    const { redirect } = await import("next/navigation");
    redirect("/admin/login");
  }
  const admin = await getAdmin();
  if (!admin) notFound();
  return (
    <div className="mx-auto min-h-dvh max-w-6xl px-4 py-6 sm:px-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <Logo />
          <nav className="flex items-center gap-1 text-sm">
            {[["/admin", "Overview"], ["/admin/users", "Users"], ["/admin/rooms", "Rooms"]].map(([href, label]) => (
              <Link key={href} href={href} className="rounded-lg px-3 py-1.5 text-muted transition-colors hover:bg-fg/5 hover:text-fg">{label}</Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-3 text-xs text-muted">
          <span className="hidden sm:inline">{admin!.email}</span>
          <Link href="/dashboard" className="hover:text-fg">Back to app</Link>
          <ThemeToggle />
        </div>
      </header>
      {children}
    </div>
  );
}
