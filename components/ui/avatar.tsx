/* eslint-disable @next/next/no-img-element */
import { cn, initials } from "@/lib/utils";

const PALETTE = ["#7765F5", "#2563EB", "#0891B2", "#059669", "#D97706", "#DB2777", "#4F46E5", "#0D9488"];
function colorFor(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

export function Avatar({
  name,
  src,
  size = 36,
  online,
  speaking,
  className,
}: {
  name: string;
  src?: string | null;
  size?: number;
  online?: boolean;
  speaking?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("relative inline-flex shrink-0", className)} style={{ width: size, height: size }}>
      {src ? (
        <img
          src={src}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          referrerPolicy="no-referrer"
          className={cn("h-full w-full rounded-full object-cover ring-1 ring-white/10", speaking && "ring-2 ring-success")}
        />
      ) : (
        <span
          aria-hidden
          className={cn("flex h-full w-full items-center justify-center rounded-full font-semibold text-white ring-1 ring-white/10", speaking && "ring-2 ring-success")}
          style={{ background: colorFor(name), fontSize: Math.max(10, size * 0.38) }}
        >
          {initials(name)}
        </span>
      )}
      {online !== undefined && (
        <span
          aria-label={online ? "Online" : "Offline"}
          className={cn(
            "absolute -bottom-0.5 -right-0.5 rounded-full border-2 border-card",
            online ? "bg-success" : "bg-zinc-600",
            speaking && "animate-pulseRing",
          )}
          style={{ width: Math.max(9, size * 0.28), height: Math.max(9, size * 0.28) }}
        />
      )}
    </span>
  );
}
