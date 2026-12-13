"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Mic, Pause, Play, Send, Users, Volume2 } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { formatTime } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";

const PEOPLE = ["Aziza", "Jamshid", "Mia", "Leo"];
const EMOJIS = ["🔥", "😂", "❤️", "👏"];
const CANNED = [
  ["Mia", "ok that scene 😂"],
  ["Jamshid", "wait rewind a bit"],
  ["Leo", "same time every Friday?"],
];

type Msg = { id: number; who: string; text: string };

/** Marketing demo only. It is a self-contained interactive illustration, not connected to a real room. */
export function RoomPreview() {
  const t = useT();
  const [playing, setPlaying] = useState(true);
  const [pos, setPos] = useState(74);
  const [msgs, setMsgs] = useState<Msg[]>([{ id: 1, who: "Aziza", text: "starting in 3… 2… 1…" }]);
  const [draft, setDraft] = useState("");
  const [floaters, setFloaters] = useState<{ id: number; e: string; x: number }[]>([]);
  const idRef = useRef(10);
  const duration = 212;

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setPos((p) => (p + 1 >= duration ? 0 : p + 1)), 1000);
    return () => clearInterval(t);
  }, [playing]);

  useEffect(() => {
    let i = 0;
    const t = setInterval(() => {
      const [who, text] = CANNED[i % CANNED.length];
      i++;
      setMsgs((m) => [...m.slice(-5), { id: idRef.current++, who, text }]);
    }, 5200);
    return () => clearInterval(t);
  }, []);

  function react(e: string) {
    const id = idRef.current++;
    setFloaters((f) => [...f, { id, e, x: 10 + Math.random() * 70 }]);
    setTimeout(() => setFloaters((f) => f.filter((x) => x.id !== id)), 1800);
  }

  function send(ev: React.FormEvent) {
    ev.preventDefault();
    if (!draft.trim()) return;
    setMsgs((m) => [...m.slice(-5), { id: idRef.current++, who: "You", text: draft.trim().slice(0, 120) }]);
    setDraft("");
  }

  return (
    <div className="glass overflow-hidden rounded-3xl shadow-[0_30px_120px_-30px_rgba(139,123,255,0.5)]">
      <div className="flex items-center justify-between border-b border-fg/10 bg-fg/5 px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <span className="flex gap-1.5" aria-hidden>
            <i className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
            <i className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
            <i className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
          </span>
          <span className="text-[13px] font-medium">{t("Friday movie night")}</span>
          <Badge variant="accent">
            {t("Preview")}
          </Badge>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted">
          <Users className="h-3.5 w-3.5" aria-hidden /> {t("{n} watching", { n: 4 })}
        </div>
      </div>

      <div className="grid md:grid-cols-[1fr_280px]">
        <div className="relative">
          <div className="relative aspect-video overflow-hidden bg-gradient-to-br from-[#1b1530] via-[#0e0e14] to-[#07070a]">
            <div className="absolute inset-0 opacity-60" style={{ background: "radial-gradient(60% 60% at 30% 30%, rgba(139,92,246,.35), transparent 70%)" }} />
            <div className="absolute inset-x-0 bottom-14 text-center text-[13px] text-white/50">{t("Your video plays here, in sync for everyone")}</div>
            <button
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? t("Pause preview") : t("Play preview")}
              className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-fg/10 backdrop-blur transition hover:scale-105 hover:bg-fg/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {playing ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6 translate-x-0.5" />}
            </button>
            <AnimatePresence>
              {floaters.map((f) => (
                <motion.span
                  key={f.id}
                  initial={{ opacity: 0, y: 0, scale: 0.6 }}
                  animate={{ opacity: [0, 1, 1, 0], y: -140, scale: 1.2 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 1.8, ease: "easeOut" }}
                  className="pointer-events-none absolute bottom-16 text-2xl"
                  style={{ left: `${f.x}%` }}
                >
                  {f.e}
                </motion.span>
              ))}
            </AnimatePresence>
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pb-3 pt-8">
              <div className="h-1 overflow-hidden rounded-full bg-fg/20">
                <div className="h-full rounded-full bg-accent transition-[width] duration-1000 ease-linear" style={{ width: `${(pos / duration) * 100}%` }} />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-white/70">
                <span className="tabular-nums">
                  {formatTime(pos)} / {formatTime(duration)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Volume2 className="h-3.5 w-3.5" aria-hidden /> {t("Host controls playback")}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3">
            <div className="flex -space-x-2">
              {PEOPLE.map((p) => (
                <Avatar key={p} name={p} size={28} className="ring-2 ring-surface rounded-full" />
              ))}
            </div>
            <div className="flex items-center gap-1" role="group" aria-label={t("Send a reaction")}>
              {EMOJIS.map((e) => (
                <button key={e} onClick={() => react(e)} className="rounded-lg px-2 py-1 text-lg transition hover:scale-110 hover:bg-fg/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" aria-label={`React ${e}`}>
                  {e}
                </button>
              ))}
              <span className="ml-2 inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-1 text-[11px] text-success">
                <Mic className="h-3 w-3" aria-hidden /> {t("Voice")}
              </span>
            </div>
          </div>
        </div>

        <div className="flex min-h-[260px] flex-col border-t border-line md:border-l md:border-t-0">
          <div className="flex-1 space-y-3 overflow-hidden p-4">
            <AnimatePresence initial={false}>
              {msgs.map((m) => (
                <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex gap-2.5">
                  <Avatar name={m.who} size={24} />
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-muted">{m.who}</p>
                    <p className="break-words text-[13px]">{m.text}</p>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
          <form onSubmit={send} className="flex gap-2 border-t border-line p-3">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t("Try the chat…")}
              aria-label={t("Preview chat message")}
              maxLength={120}
              className="h-9 min-w-0 flex-1 rounded-full border border-fg/15 bg-fg/[0.07] px-3.5 text-[13px] focus-visible:border-accent focus-visible:outline-none"
            />
            <button aria-label={t("Send")} className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-white transition hover:bg-accent-hover">
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
