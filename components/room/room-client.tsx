"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Copy, Info, Loader2, Lock, MessageSquare, Mic, Settings2, UserPlus, Users, WifiOff } from "lucide-react";
import { toast } from "@/lib/toast";
import { leaveRoomAction } from "@/app/actions/rooms";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRoom } from "@/hooks/use-room";
import { can } from "@/lib/shared/permissions";
import { sourceLabel } from "@/lib/shared/video";
import { ChangeVideoDialog } from "./change-video-dialog";
import { ChatPanel } from "./chat-panel";
import { InviteDialog } from "./invite-dialog";
import { ParticipantsPanel } from "./participants-panel";
import { FloatingReactions, ReactionBar } from "./reactions";
import { RoomSettingsDialog } from "./room-settings-dialog";
import { VideoStage } from "./video-stage";
import { VoicePanel } from "./voice-panel";
import { useT } from "@/lib/i18n/client";

export function RoomClient({ roomId, userId }: { roomId: string; userId: string }) {
  const t = useT();
  const router = useRouter();
  const { state, serverNow, actions } = useRoom(roomId);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);

  useEffect(() => {
    if (state.notice) toast(state.notice.message);
  }, [state.notice]);

  async function leave() {
    await actions.leave();
    await leaveRoomAction(roomId).catch(() => {});
    router.push("/dashboard");
  }

  // ---- terminal / loading states ----------------------------------------
  if (state.status === "removed" || state.status === "ended" || state.status === "error") {
    const title = state.status === "removed" ? t("You can't be in this room") : state.status === "ended" ? t("This room has ended") : t("Couldn't open the room");
    return (
      <Centered>
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="mt-2 max-w-sm text-sm text-muted">{t(state.error ?? "Something went wrong.")}</p>
        <div className="mt-6 flex gap-2">
          <Link href="/dashboard" className={buttonVariants({ variant: "secondary" })}>
            {t("Back to dashboard")}
          </Link>
          {state.status === "error" && <Button onClick={() => location.reload()}>{t("Try again")}</Button>}
        </div>
      </Centered>
    );
  }

  if (!state.room || !state.you) {
    return (
      <Centered>
        <Loader2 className="h-7 w-7 animate-spin text-muted" aria-hidden />
        <p className="mt-4 text-sm text-muted" role="status">
          {state.error ? t("Can't reach the realtime server: {error}", { error: t(state.error) }) : t("Joining room…")}
        </p>
        {state.error && <p className="mt-1 max-w-xs text-xs text-muted">{t("Still trying. Check your connection if this doesn't clear.")}</p>}
        <Link href="/dashboard" className={buttonVariants({ variant: "ghost", size: "sm", className: "mt-6" })}>
          {t("Cancel")}
        </Link>
      </Centered>
    );
  }

  const { room, you, members, playback } = state;
  const settings = { membersCanChat: room.membersCanChat, membersCanReact: room.membersCanReact, membersCanControlPlayback: room.membersCanControlPlayback };
  const canControl = can(you.role, "playback.control", settings);
  const canChat = can(you.role, "chat.send", settings, { muted: you.muted });
  const canReact = can(you.role, "react", settings, { muted: you.muted });
  const connected = state.status === "joined";
  const online = [...members.values()].filter((m) => m.online).length;
  const host = members.get(room.hostId);

  return (
    <div className="flex min-h-[100dvh] flex-col">
      {/* top bar */}
      <header className="glass-bar sticky top-0 z-40 flex h-14 items-center gap-2 px-3 sm:gap-3 sm:px-5">
        <Button size="iconSm" variant="ghost" onClick={() => setLeaveOpen(true)} aria-label={t("Leave room")}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 truncate text-sm font-semibold">
            <span className="truncate">{room.name}</span>
            {(room.isPrivate || room.hasPassword) && <Lock className="h-3.5 w-3.5 shrink-0 text-muted" aria-label={t("Private room")} />}
          </h1>
          <p className="flex items-center gap-2 text-xs text-muted">
            <button
              onClick={() => { void navigator.clipboard?.writeText(room.code).then(() => toast.success(t("Room code copied"))); }}
              className="inline-flex items-center gap-1 rounded font-mono tracking-wider hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              aria-label={t("Copy room code {code}", { code: room.code })}
            >
              {room.code} <Copy className="h-3 w-3" aria-hidden />
            </button>
            <span aria-hidden>·</span>
            <span>{t("{n} online", { n: online })}</span>
          </p>
        </div>
        {state.status === "reconnecting" ? (
          <Badge variant="warn" role="status">
            <WifiOff className="h-3 w-3" aria-hidden /> {t("Reconnecting…")}
          </Badge>
        ) : (
          <Badge variant="success" className="hidden sm:inline-flex" role="status">
            <span className="h-1.5 w-1.5 rounded-full bg-success" /> Live{state.rttMs !== null ? ` · ${Math.round(state.rttMs)} ms` : ""}
          </Badge>
        )}
        <Button size="sm" variant="secondary" onClick={() => setInviteOpen(true)}>
          <UserPlus className="h-4 w-4" /> <span className="hidden sm:inline">{t("Invite")}</span>
        </Button>
        {you.role === "host" && (
          <Button size="iconSm" variant="ghost" onClick={() => setSettingsOpen(true)} aria-label={t("Room settings")}>
            <Settings2 className="h-4 w-4" />
          </Button>
        )}
      </header>

      <div className="grid flex-1 grid-cols-1 gap-4 p-3 sm:p-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        {/* main */}
        <main className="min-w-0 space-y-4">
          <div className="relative">
            <VideoStage playback={playback} canControl={canControl} serverNow={serverNow} actions={actions} onChangeVideo={() => setVideoOpen(true)} connected={connected} />
            <FloatingReactions reactions={state.reactions} members={members} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-[15px] font-medium">{playback?.videoTitle ?? (playback?.videoSource === "none" ? t("Nothing playing") : "Shared video")}</p>
              {playback && playback.videoSource !== "none" && <p className="text-xs text-muted">{sourceLabel(playback.videoSource)}</p>}
            </div>
            <div className="flex items-center gap-2">
              {canControl && (
                <Button size="sm" variant="secondary" onClick={() => setVideoOpen(true)}>
                  {t("Change video")}
                </Button>
              )}
              <ReactionBar disabled={!canReact || !connected} onReact={(e) => void actions.react(e).then((r) => !r.ok && toast.error(r.message))} />
            </div>
          </div>
        </main>

        {/* sidebar */}
        <aside className="flex min-h-[420px] flex-col overflow-hidden glass rounded-3xl lg:sticky lg:top-[4.5rem] lg:h-[calc(100dvh-6rem)]">
          <Tabs defaultValue="chat" className="flex min-h-0 flex-1 flex-col">
            <TabsList className="m-2 grid grid-cols-4">
              <TabsTrigger value="chat" aria-label={t("Chat")}>
                <MessageSquare className="h-4 w-4" aria-hidden />
                <span className="ml-1.5 hidden xl:inline">{t("Chat")}</span>
              </TabsTrigger>
              <TabsTrigger value="people" aria-label={t("People")}>
                <Users className="h-4 w-4" aria-hidden />
                <span className="ml-1.5 hidden xl:inline">{online}</span>
              </TabsTrigger>
              <TabsTrigger value="voice" aria-label={t("Voice")}>
                <Mic className="h-4 w-4" aria-hidden />
                <span className="ml-1.5 hidden xl:inline">{t("Voice")}</span>
              </TabsTrigger>
              <TabsTrigger value="info" aria-label={t("Room info")}>
                <Info className="h-4 w-4" aria-hidden />
                <span className="ml-1.5 hidden xl:inline">{t("Info")}</span>
              </TabsTrigger>
            </TabsList>
            <TabsContent value="chat" className="mt-0 min-h-0 flex-1">
              <ChatPanel
                messages={state.messages}
                members={members}
                selfId={userId}
                canSend={canChat && connected}
                disabledReason={!connected ? t("Reconnecting…") : you.muted ? t("You've been muted") : t("Chat is turned off for members")}
                typing={state.typing}
                canDeleteAny={(authorId) => {
                  const author = members.get(authorId);
                  return can(you.role, "chat.delete.any", settings) && (!author || author.role !== "host") && !(you.role === "moderator" && author?.role === "moderator");
                }}
                onSend={async (t) => actions.sendChat(t).then((r) => ({ ok: r.ok, message: r.ok ? undefined : r.message }))}
                onDelete={async (id) => {
                  const r = await actions.deleteChat(id);
                  if (!r.ok) toast.error(r.message);
                }}
                onTyping={actions.setTyping}
              />
            </TabsContent>
            <TabsContent value="people" className="mt-0 min-h-0 flex-1 overflow-y-auto">
              <ParticipantsPanel members={members} selfId={userId} selfRole={you.role} actions={actions} />
            </TabsContent>
            <TabsContent value="voice" className="mt-0 min-h-0 flex-1 overflow-y-auto">
              <VoicePanel roomId={roomId} members={members} selfId={userId} selfMuted={you.muted} />
            </TabsContent>
            <TabsContent value="info" className="mt-0 min-h-0 flex-1 overflow-y-auto">
              <dl className="space-y-4 p-5 text-sm">
                <Row label={t("Room")}>{room.name}</Row>
                {room.description && <Row label={t("About")}>{room.description}</Row>}
                <Row label={t("Host")}>{host?.displayName ?? "Unknown"}</Row>
                <Row label={t("Code")}><span className="font-mono tracking-wider">{room.code}</span></Row>
                <Row label={t("Capacity")}>{online} / {room.maxParticipants}</Row>
                <Row label={t("Access")}>{room.hasPassword ? t("Password protected") : room.isPrivate ? t("Private (link or code)") : t("Public")}{room.isLocked ? " · Locked" : ""}</Row>
                <Row label={t("Members can")}>
                  {[room.membersCanControlPlayback && "control playback", room.membersCanChat && "chat", room.membersCanReact && "react"].filter(Boolean).join(", ") || "only watch"}
                </Row>
                {state.rttMs !== null && <Row label={t("Sync")}>{t("Latency {ms} ms", { ms: Math.round(state.rttMs) })}</Row>}
              </dl>
            </TabsContent>
          </Tabs>
        </aside>
      </div>

      <InviteDialog open={inviteOpen} onOpenChange={setInviteOpen} roomId={roomId} code={room.code} roomName={room.name} />
      {canControl && <ChangeVideoDialog open={videoOpen} onOpenChange={setVideoOpen} actions={actions} />}
      {you.role === "host" && <RoomSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} room={room} actions={actions} onEnded={() => router.push("/dashboard")} />}
      <ConfirmDialog
        open={leaveOpen}
        onOpenChange={setLeaveOpen}
        danger={false}
        title={t("Leave this room?")}
        description={you.role === "host" ? t("You're the host. Hosting passes to someone still in the room; if nobody is, the room ends.") : t("You can rejoin later with the link or code, if the room is still open.")}
        confirmLabel={t("Leave")}
        onConfirm={leave}
      />
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wider text-muted">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-[100dvh] flex-col items-center justify-center p-6 text-center">{children}</div>;
}
