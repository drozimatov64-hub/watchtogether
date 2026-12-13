import Link from "next/link";
import { Menu } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { buttonVariants } from "@/components/ui/button";
import { supabaseServer } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

const links = [
  { href: "/features", label: "Features" },
  { href: "/about", label: "About" },
  { href: "/#faq", label: "FAQ" },
];

export async function MarketingNav() {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return (
    <header className="sticky top-3 z-40 px-3">
      <nav aria-label="Main" className="glass-pill mx-auto flex h-14 max-w-5xl items-center justify-between rounded-full pl-5 pr-2.5">
        <Logo />
        <div className="hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-full px-3.5 py-2 text-sm text-muted transition-colors hover:bg-white/10 hover:text-fg">
              {l.label}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {user ? (
            <Link href="/dashboard" className={buttonVariants({ size: "sm" })}>
              Open dashboard
            </Link>
          ) : (
            <>
              <Link href="/login" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "hidden sm:inline-flex")}>
                Sign in
              </Link>
              <Link href="/register" className={buttonVariants({ size: "sm" })}>
                Get started
              </Link>
            </>
          )}
          <details className="relative md:hidden">
            <summary className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "list-none [&::-webkit-details-marker]:hidden")} aria-label="Menu">
              <Menu className="h-5 w-5" />
            </summary>
            <div className="glass-strong absolute right-0 mt-3 w-52 rounded-2xl p-1.5">
              {links.map((l) => (
                <Link key={l.href} href={l.href} className="block rounded-xl px-3 py-2 text-sm hover:bg-white/10">
                  {l.label}
                </Link>
              ))}
              {!user && (
                <Link href="/login" className="block rounded-xl px-3 py-2 text-sm hover:bg-white/10">
                  Sign in
                </Link>
              )}
            </div>
          </details>
        </div>
      </nav>
    </header>
  );
}
