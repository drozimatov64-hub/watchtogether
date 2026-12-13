"use client";
import { REACTION_EMOJIS } from "@/lib/shared/protocol";
import type { FloatingReaction } from "@/hooks/use-room";
import type { MemberView } from "@/lib/shared/protocol";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";

export function ReactionBar({ disabled, onReact, className }: { disabled: boolean; onReact: (emoji: string) => void; className?: string }) {
  const t = useT();
  return (
    <div className={cn("flex flex-wrap items-center gap-1", className)} role="group" aria-label={t("Send a reaction")}>
      {REACTION_EMOJIS.map((e) => (
        <button
          key={e}
          disabled={disabled}
          onClick={() => onReact(e)}
          aria-label={`React ${e}`}
          className="flex h-9 w-9 items-center justify-center rounded-xl text-lg transition-transform hover:scale-110 hover:bg-fg/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent active:scale-95 disabled:pointer-events-none disabled:opacity-40"
        >
          {e}
        </button>
      ))}
    </div>
  );
}

/** Emoji float up over the video; purely visual, they expire on their own. */
export function FloatingReactions({ reactions, members }: { reactions: FloatingReaction[]; members: Map<string, MemberView> }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden" aria-hidden>
      {reactions.map((r) => {
        const seed = [...r.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
        const left = 8 + (seed % 80);
        return (
          <span key={r.id} className="absolute bottom-16 flex flex-col items-center animate-[floatUp_3s_ease-out_forwards]" style={{ left: `${left}%` }}>
            <span className="text-4xl drop-shadow-lg">{r.emoji}</span>
            <span className="mt-0.5 rounded-full bg-black/60 px-1.5 py-px text-[10px] text-white/80">{members.get(r.userId)?.displayName ?? ""}</span>
          </span>
        );
      })}
    </div>
  );
}
