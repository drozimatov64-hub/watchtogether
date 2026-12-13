import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("h-7 w-7", className)} aria-hidden>
      <defs>
        <linearGradient id="wt-bg" x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor="#9A8CFF" />
          <stop offset="0.55" stopColor="#6B5CF0" />
          <stop offset="1" stopColor="#C45BE0" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#wt-bg)" />
      <circle cx="11.9" cy="16" r="7.4" fill="#fff" fillOpacity="0.15" stroke="#fff" strokeOpacity="0.45" strokeWidth="0.3" />
      <circle cx="20.1" cy="16" r="7.4" fill="#fff" fillOpacity="0.15" stroke="#fff" strokeOpacity="0.45" strokeWidth="0.3" />
      <path d="M14.5 11.9v8.2a0.9 0.9 0 0 0 1.35 0.75l6.2-4.1a0.9 0.9 0 0 0 0-1.5l-6.2-4.1a0.9 0.9 0 0 0-1.35 0.75z" fill="#fff" />
    </svg>
  );
}

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent", className)}>
      <LogoMark />
      <span className="text-[15px] font-semibold tracking-tight">WatchTogether</span>
    </Link>
  );
}
