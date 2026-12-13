"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, Send, Trash2 } from "lucide-react";
import { toast } from "@/lib/toast";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { ChatMessageView, MemberView } from "@/lib/shared/protocol";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";

interface Props {
  messages: ChatMessageView[];
  members: Map<string, MemberView>;
  selfId: string;
  canSend: boolean;
  disabledReason: string;
  typing: string[];
  canDeleteAny: (authorId: string) => boolean;
  onSend: (text: string) => Promise<{ ok: boolean; message?: string }>;
  onDelete: (id: string) => Promise<void>;
  onTyping: (typing: boolean) => void;
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export function ChatPanel({ messages, members, selfId, canSend, disabledReason, typing, canDeleteAny, onSend, onDelete, onTyping }: Props) {
  const t = useT();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const [unseen, setUnseen] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastCount = useRef(messages.length);

  const scrollToBottom = (smooth = false) => listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: smooth ? "smooth" : "auto" });

  useLayoutEffect(() => {
    scrollToBottom();
  }, []);

  useEffect(() => {
    const added = messages.length - lastCount.current;
    lastCount.current = messages.length;
    if (added <= 0) return;
    const mine = messages[messages.length - 1]?.userId === selfId;
    if (atBottom || mine) scrollToBottom(true);
    else setUnseen((n) => n + added);
  }, [messages, atBottom, selfId]);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    const content = text.trim();
    if (!content || sending || !canSend) return;
    setSending(true);
    const res = await onSend(content);
    setSending(false);
    if (res.ok) {
      setText("");
      onTyping(false);
    } else toast.error(res.message ?? "Message couldn't be sent.");
  }

  function onChange(v: string) {
    setText(v);
    if (!canSend) return;
    onTyping(v.length > 0);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => onTyping(false), 3000);
  }

  const typingNames = typing.filter((id) => id !== selfId).map((id) => members.get(id)?.displayName ?? t("Someone"));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          const near = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
          setAtBottom(near);
          if (near) setUnseen(0);
        }}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4"
        role="log"
        aria-live="polite"
        aria-label={t("Chat messages")}
      >
        {messages.length === 0 && <p className="py-10 text-center text-sm text-muted">{t("No messages yet. Say hi 👋")}</p>}
        {messages.map((m, i) => {
          const author = members.get(m.userId);
          const prev = messages[i - 1];
          const grouped = prev?.userId === m.userId && new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime() < 120_000;
          const mine = m.userId === selfId;
          return (
            <div key={m.id} className={cn("group flex gap-2.5", grouped && "-mt-2")}>
              <div className="w-8 shrink-0">{!grouped && <Avatar name={author?.displayName ?? "?"} src={author?.avatarUrl} size={32} />}</div>
              <div className="min-w-0 flex-1">
                {!grouped && (
                  <p className="text-[13px]">
                    <span className="font-medium">{mine ? "You" : (author?.displayName ?? t("Former member"))}</span>
                    {author?.role && author.role !== "member" && <span className="ml-1.5 rounded bg-accent/15 px-1.5 py-px text-[10px] font-medium uppercase tracking-wide text-accent">{author.role}</span>}
                    <span className="ml-2 text-[11px] text-muted">{clock(m.createdAt)}</span>
                  </p>
                )}
                <div className="flex items-start gap-1">
                  <p className="min-w-0 whitespace-pre-wrap break-words text-sm text-fg/90 [overflow-wrap:anywhere]">{m.content}</p>
                  {(mine || canDeleteAny(m.userId)) && (
                    <button
                      onClick={() => void onDelete(m.id)}
                      aria-label={t("Delete message")}
                      className="mt-0.5 shrink-0 rounded p-0.5 text-muted opacity-0 transition-opacity hover:text-danger focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {unseen > 0 && (
        <button onClick={() => { scrollToBottom(true); setUnseen(0); }} className="mx-auto -mt-10 mb-2 flex items-center gap-1.5 rounded-full bg-accent px-3 py-1.5 text-xs font-medium text-white shadow-lg">
          <ArrowDown className="h-3.5 w-3.5" aria-hidden /> {t("{n} new", { n: unseen })}
        </button>
      )}

      <div className="h-5 px-4 text-xs text-muted" aria-live="polite">
        {typingNames.length > 0 && (typingNames.length > 2 ? t("Several people are typing…") : typingNames.length === 1 ? t("{a} is typing…", { a: typingNames[0] }) : t("{a} and {b} are typing…", { a: typingNames[0], b: typingNames[1] }))}
      </div>
      <form onSubmit={submit} className="flex gap-2 border-t border-line p-3">
        <label htmlFor="chat-input" className="sr-only">
          {t("Message")}
        </label>
        <textarea
          id="chat-input"
          value={text}
          rows={1}
          maxLength={1000}
          disabled={!canSend}
          placeholder={canSend ? t("Send a message") : disabledReason}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
          className="max-h-28 min-h-10 flex-1 resize-none rounded-xl border border-line bg-surface px-3 py-2 text-sm placeholder:text-muted focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 disabled:opacity-60"
        />
        <Button type="submit" size="icon" className="h-10 w-10 shrink-0" disabled={!canSend || !text.trim()} loading={sending} aria-label={t("Send message")}>
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}
