"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clock, DoorOpen, Home, LogOut, Settings, User, Users, Wifi, WifiOff } from "lucide-react";
import { signOutAction } from "@/app/actions/auth";
import { Avatar } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { usePresence } from "@/components/providers/presence";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Logo } from "./logo";
import { NotificationBell } from "./notification-bell";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: Home },
  { href: "/rooms", label: "Rooms", icon: DoorOpen },
  { href: "/friends", label: "Friends", icon: Users },
  { href: "/history", label: "History", icon: Clock },
  { href: "/settings", label: "Settings", icon: Settings },
];

export interface ShellUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  unread: number;
}

export function AppShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const t = useT();
  const pathname = usePathname();
  const { connection } = usePresence();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[248px_1fr]">
      {/* Desktop sidebar */}
      <aside className="glass sticky top-3 m-3 hidden h-[calc(100dvh-1.5rem)] flex-col rounded-3xl p-4 md:flex">
        <div className="px-2 py-1.5">
          <Logo href="/dashboard" />
        </div>
        <nav aria-label={t("Primary")} className="mt-8 flex flex-1 flex-col gap-1">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={isActive(n.href) ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                isActive(n.href) ? "bg-fg/15 text-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_6px_18px_-8px_rgba(0,0,0,0.6)]" : "text-muted hover:bg-fg/8 hover:text-fg",
              )}
            >
              <n.icon className={cn("h-[18px] w-[18px]", isActive(n.href) && "text-accent-light")} aria-hidden />
              {t(n.label)}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2 px-3 pb-2 text-xs text-muted" role="status">
          {connection === "online" ? <Wifi className="h-3.5 w-3.5 text-success" aria-hidden /> : <WifiOff className="h-3.5 w-3.5 text-warn" aria-hidden />}
          {connection === "online" ? t("Live") : connection === "connecting" ? t("Connecting…") : t("Reconnecting…")}
        </div>
      </aside>

      <div className="flex min-w-0 flex-col pb-28 md:pb-0">
        <header className="glass-bar sticky top-0 z-30 flex h-16 items-center justify-between px-4 sm:px-8">
          <div className="md:hidden">
            <Logo href="/dashboard" />
          </div>
          <div className="hidden md:block" />
          <div className="flex items-center gap-1.5">
            <LanguageSwitcher />
            <ThemeToggle />
            <NotificationBell userId={user.id} initialUnread={user.unread} />
            <DropdownMenu>
              <DropdownMenuTrigger className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" aria-label={t("Account menu")}>
                <Avatar name={user.displayName} src={user.avatarUrl} size={34} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>@{user.username}</DropdownMenuLabel>
                <DropdownMenuItem asChild>
                  <Link href={`/profile/${user.username}`}>
                    <User className="h-4 w-4" /> {t("Profile")}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/settings">
                    <Settings className="h-4 w-4" /> {t("Settings")}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <form action={signOutAction}>
                  <DropdownMenuItem asChild danger>
                    <button type="submit" className="w-full">
                      <LogOut className="h-4 w-4" /> {t("Sign out")}
                    </button>
                  </DropdownMenuItem>
                </form>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main id="content" className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-8">
          {children}
        </main>
      </div>

      {/* Mobile floating tab bar, iOS style */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)] md:hidden">
        <nav aria-label={t("Primary")} className="glass-pill pointer-events-auto grid w-full max-w-md grid-cols-5 rounded-[28px] p-1.5">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={isActive(n.href) ? "page" : undefined}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-[22px] py-2 text-[10.5px] font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                isActive(n.href) ? "bg-fg/20 text-fg shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]" : "text-muted",
              )}
            >
              <n.icon className={cn("h-[21px] w-[21px]", isActive(n.href) && "text-accent-light")} aria-hidden />
              {t(n.label)}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
