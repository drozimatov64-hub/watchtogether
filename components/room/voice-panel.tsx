"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Mic, MicOff, PhoneOff, Headphones, AlertTriangle, WifiOff } from "lucide-react";
import { Room, RoomEvent, Track, ConnectionState, type RemoteParticipant, type Participant } from "livekit-client";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { loadAudioSettings } from "@/lib/audio-settings";
import type { MemberView } from "@/lib/shared/protocol";
import { cn } from "@/lib/utils";
import { useT, Tr } from "@/lib/i18n/client";

type Phase = "checking" | "unavailable" | "idle" | "connecting" | "connected" | "error";

export function VoicePanel({ roomId, members, selfId, selfMuted }: { roomId: string; members: Map<string, MemberView>; selfId: string; selfMuted: boolean }) {
  const t = useT();
  const [phase, setPhase] = useState<Phase>("checking");
  const [error, setError] = useState<string | null>(null);
  const [micOn, setMicOn] = useState(false);
  const [micDenied, setMicDenied] = useState(false);
  const [connState, setConnState] = useState<ConnectionState>(ConnectionState.Disconnected);
  const [speaking, setSpeaking] = useState<Set<string>>(new Set());
  const [inVoice, setInVoice] = useState<string[]>([]);
  const roomRef = useRef<Room | null>(null);
  const audioHost = useRef<HTMLDivElement>(null);

  // Honest availability check: the server tells us whether LiveKit keys exist.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/livekit/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((s: { configured: boolean }) => !cancelled && setPhase(s.configured ? "idle" : "unavailable"))
      .catch(() => !cancelled && (setPhase("error"), setError("Couldn't check voice availability.")));
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshParticipants = useCallback((room: Room) => {
    setInVoice([room.localParticipant.identity, ...[...room.remoteParticipants.values()].map((p) => p.identity)]);
  }, []);

  const disconnect = useCallback(async () => {
    const room = roomRef.current;
    roomRef.current = null;
    if (room) await room.disconnect();
    audioHost.current?.replaceChildren();
    setMicOn(false);
    setInVoice([]);
    setSpeaking(new Set());
    setPhase((p) => (p === "unavailable" ? p : "idle"));
  }, []);

  useEffect(() => () => void disconnect(), [disconnect]);

  async function connect() {
    setError(null);
    setMicDenied(false);
    setPhase("connecting");
    try {
      const res = await fetch("/api/livekit/token", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ roomId }) });
      const data = await res.json();
      if (res.status === 503) return setPhase("unavailable");
      if (!res.ok) throw new Error(data.message ?? "Couldn't join voice.");

      const prefs = loadAudioSettings();
      const room = new Room({
        adaptiveStream: true,
        dynacast: true,
        audioCaptureDefaults: {
          deviceId: prefs.inputDeviceId !== "default" ? prefs.inputDeviceId : undefined,
          echoCancellation: prefs.echoCancellation,
          noiseSuppression: prefs.noiseSuppression,
          autoGainControl: prefs.autoGainControl,
        },
        audioOutput: { deviceId: prefs.outputDeviceId !== "default" ? prefs.outputDeviceId : undefined },
      });
      room
        .on(RoomEvent.TrackSubscribed, (track, _pub, participant: RemoteParticipant) => {
          if (track.kind !== Track.Kind.Audio) return;
          const el = track.attach();
          el.dataset.participant = participant.identity;
          el.volume = prefs.volume;
          audioHost.current?.appendChild(el);
        })
        .on(RoomEvent.TrackUnsubscribed, (track) => track.detach().forEach((el) => el.remove()))
        .on(RoomEvent.ParticipantConnected, () => refreshParticipants(room))
        .on(RoomEvent.ParticipantDisconnected, () => refreshParticipants(room))
        .on(RoomEvent.ActiveSpeakersChanged, (list: Participant[]) => setSpeaking(new Set(list.map((p) => p.identity))))
        .on(RoomEvent.ConnectionStateChanged, (s) => setConnState(s))
        .on(RoomEvent.Disconnected, () => {
          if (roomRef.current === room) void disconnect();
        });

      await room.connect(data.url, data.token);
      roomRef.current = room;
      refreshParticipants(room);
      setPhase("connected");

      if (data.canPublish && !prefs.joinMuted) {
        try {
          await room.localParticipant.setMicrophoneEnabled(true);
          setMicOn(true);
        } catch (e) {
          if (e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError")) setMicDenied(true);
          else setError("Your microphone couldn't be started.");
        }
      }
    } catch (e) {
      roomRef.current?.disconnect();
      roomRef.current = null;
      setPhase("error");
      setError(e instanceof Error ? e.message : "Couldn't join voice.");
    }
  }

  async function toggleMic() {
    const room = roomRef.current;
    if (!room || selfMuted) return;
    try {
      await room.localParticipant.setMicrophoneEnabled(!micOn);
      setMicOn(!micOn);
      setMicDenied(false);
    } catch (e) {
      if (e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError")) setMicDenied(true);
      else setError("Your microphone couldn't be started.");
    }
  }

  // If a moderator mutes us while connected, stop publishing immediately.
  useEffect(() => {
    if (selfMuted && roomRef.current && micOn) {
      void roomRef.current.localParticipant.setMicrophoneEnabled(false);
      setMicOn(false);
    }
  }, [selfMuted, micOn]);

  if (phase === "checking")
    return (
      <div className="flex items-center justify-center p-8 text-muted" role="status">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
        <span className="sr-only">{t("Checking voice")}</span>
      </div>
    );

  if (phase === "unavailable")
    return (
      <div className="p-5 text-center">
        <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-surface text-muted">
          <MicOff className="h-5 w-5" aria-hidden />
        </span>
        <p className="text-sm font-medium">{t("Voice chat is unavailable")}</p>
        <p className="mt-1 text-[13px] text-muted">{t("This server hasn't been connected to a voice provider (LiveKit) yet. Video sync and text chat work normally.")}</p>
      </div>
    );

  return (
    <div className="p-4">
      <div ref={audioHost} className="hidden" aria-hidden />
      {phase !== "connected" ? (
        <div className="text-center">
          <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-surface text-accent">
            <Headphones className="h-5 w-5" aria-hidden />
          </span>
          <p className="text-sm font-medium">{t("Talk while you watch")}</p>
          <p className="mt-1 text-[13px] text-muted">{t("Join voice to hear and speak with everyone in the room.")}</p>
          {selfMuted && <p className="mt-2 text-xs text-warn">{t("A moderator muted you. You can listen but not speak.")}</p>}
          <Button className="mt-4" onClick={connect} loading={phase === "connecting"}>
            <Mic className="h-4 w-4" /> {t("Join voice")}
          </Button>
          {error && (
            <p role="alert" className="mt-3 flex items-start justify-center gap-1.5 text-[13px] text-danger">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> <Tr>{error}</Tr>
            </p>
          )}
        </div>
      ) : (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <span className={cn("inline-flex items-center gap-1.5 text-xs", connState === ConnectionState.Connected ? "text-success" : "text-warn")}>
              {connState === ConnectionState.Connected ? <span className="h-1.5 w-1.5 rounded-full bg-success" /> : <WifiOff className="h-3.5 w-3.5" aria-hidden />}
              {connState === ConnectionState.Connected ? t("Voice connected") : t("Reconnecting voice…")}
            </span>
          </div>
          <ul className="space-y-1">
            {inVoice.map((id) => {
              const m = members.get(id);
              if (!m) return null;
              return (
                <li key={id} className="flex items-center gap-3 rounded-xl px-2 py-1.5">
                  <Avatar name={m.displayName} src={m.avatarUrl} size={32} speaking={speaking.has(id)} />
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {m.displayName}
                    {id === selfId && <span className="text-muted"> (you)</span>}
                  </span>
                  {speaking.has(id) && <span className="text-[11px] text-success">speaking</span>}
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex gap-2">
            <Button variant={micOn ? "secondary" : "primary"} className="flex-1" onClick={toggleMic} disabled={selfMuted} aria-pressed={micOn}>
              {micOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />} {micOn ? t("Mute mic") : t("Unmute mic")}
            </Button>
            <Button variant="danger" onClick={() => void disconnect()} aria-label={t("Leave voice")}>
              <PhoneOff className="h-4 w-4" />
            </Button>
          </div>
          {micDenied && <p role="alert" className="mt-3 text-[13px] text-danger">{t("Microphone access is blocked. Allow it in your browser's site settings to speak.")}</p>}
          {error && <p role="alert" className="mt-3 text-[13px] text-danger"><Tr>{error}</Tr></p>}
        </div>
      )}
    </div>
  );
}
