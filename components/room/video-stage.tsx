"use client";
import { toast } from "@/lib/toast";
import { useT } from "@/lib/i18n/client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Film, Loader2, Maximize, Minimize, Pause, Play, Volume1, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { HtmlPlayer } from "./players/html-player";
import type { PlayerEvents, PlayerHandle } from "./players/types";
import { YouTubePlayer } from "./players/youtube-player";
import { usePlaybackSync } from "@/hooks/use-playback-sync";
import { useAudioSettings } from "@/lib/audio-settings";
import { currentPosition } from "@/lib/shared/playback";
import type { PlaybackSnapshot } from "@/lib/shared/protocol";
import { capabilitiesFor, sourceLabel } from "@/lib/shared/video";
import { cn, formatTime } from "@/lib/utils";
import type { useRoom } from "@/hooks/use-room";

type Actions = ReturnType<typeof useRoom>["actions"];

interface Props {
  playback: PlaybackSnapshot | null;
  canControl: boolean;
  serverNow: () => number;
  actions: Actions;
  onChangeVideo: () => void;
  connected: boolean;
}

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

export function VideoStage({ playback, canControl, serverNow, actions, onChangeVideo, connected }: Props) {
  const t = useT();
  const containerRef = useRef<HTMLDivElement>(null);
  const [handle, setHandle] = useState<PlayerHandle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [scrub, setScrub] = useState<number | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [signed, setSigned] = useState<{ path: string; url: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const { settings, loaded } = useAudioSettings();
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [ytTitle, setYtTitle] = useState<string | null>(null);

  useEffect(() => {
    if (loaded) setVolume(settings.volume);
  }, [loaded, settings.volume]);

  const source = playback?.videoSource ?? "none";
  const videoKey = `${source}:${playback?.videoId ?? playback?.videoUrl ?? ""}:${reloadKey}`;

  // New video => reset player state.
  useEffect(() => {
    setHandle(null);
    setError(null);
    setDuration(0);
    setTime(0);
    setYtTitle(null);
  }, [videoKey]);

  // Uploaded files live in a private bucket: ask the server for a short-lived signed URL.
  useEffect(() => {
    if (source !== "upload" || !playback?.videoUrl || !connected) return;
    let cancelled = false;
    const path = playback.videoUrl;
    if (signed?.path === path) return;
    void actions.mediaUrl().then((res) => {
      if (cancelled) return;
      if (res.ok) setSigned({ path, url: res.url });
      else setError(res.message);
    });
    return () => {
      cancelled = true;
    };
  }, [source, playback?.videoUrl, connected, actions, signed?.path, reloadKey]);

  const sync = usePlaybackSync({ handle, playback, serverNow, requestSync: actions.requestSync, enabled: !error });

  const events = useMemo<PlayerEvents>(
    () => ({
      onReady: (h) => setHandle(h),
      onBuffering: (b) => sync.setBuffering(b),
      onEnded: () => sync.setBuffering(false),
      onError: (m) => setError(m),
      onDuration: (d) => d > 0 && setDuration(d),
      onTitle: (t) => setYtTitle(t),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Progress ticker.
  useEffect(() => {
    if (!handle) return;
    const t = setInterval(() => {
      setTime(handle.getTime());
      const d = handle.getDuration();
      if (d > 0) setDuration(d);
    }, 250);
    return () => clearInterval(t);
  }, [handle]);

  useEffect(() => {
    const onFs = () => setFullscreen(document.fullscreenElement === containerRef.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.().catch(() => {});
  }, []);

  const caps = capabilitiesFor(source);
  const isPlaying = playback?.isPlaying ?? false;
  const shown = scrub ?? time;
  const title = playback?.videoTitle || ytTitle;

  async function togglePlay() {
    if (!canControl || !handle) return;
    const pos = Math.max(0, handle.getTime());
    const res = await actions.control({ type: isPlaying ? "pause" : "play", position: pos });
    if (!res.ok) toastError(res.message);
  }

  async function commitSeek(v: number) {
    setScrub(null);
    if (!canControl) return;
    const res = await actions.control({ type: "seek", position: v });
    if (!res.ok) toastError(res.message);
  }

  const VolIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div ref={containerRef} className={cn("group/stage relative overflow-hidden bg-black", fullscreen ? "h-screen w-screen" : "aspect-video w-full rounded-3xl border border-white/10 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.8)]")}>
      {/* player */}
      <div className="absolute inset-0">
        {source === "youtube" && playback?.videoId && !error && <YouTubePlayer key={videoKey} videoId={playback.videoId} events={events} volume={volume} muted={muted} />}
        {source === "direct" && playback?.videoUrl && !error && <HtmlPlayer key={videoKey} src={playback.videoUrl} events={events} volume={volume} muted={muted} />}
        {source === "upload" && signed && signed.path === playback?.videoUrl && !error && <HtmlPlayer key={videoKey + signed.url} src={signed.url} events={events} volume={volume} muted={muted} />}
      </div>

      {/* empty state */}
      {source === "none" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <Film className="h-10 w-10 text-muted" aria-hidden />
          <p className="text-[15px] font-medium">{t("No video selected yet")}</p>
          <p className="max-w-xs text-sm text-muted">{canControl ? t("Paste a YouTube or direct video link, or upload a file, to get started.") : t("Waiting for the host to choose a video.")}</p>
          {canControl && <Button onClick={onChangeVideo}>{t("Choose a video")}</Button>}
        </div>
      )}

      {/* loading */}
      {source !== "none" && !handle && !error && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/60" role="status">
          <Loader2 className="h-7 w-7 animate-spin text-muted" aria-hidden />
          <span className="sr-only">{t("Loading video")}</span>
        </div>
      )}
      {handle && sync.buffering && !error && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center" role="status">
          <Loader2 className="h-9 w-9 animate-spin text-white/80" aria-hidden />
          <span className="sr-only">{t("Buffering")}</span>
        </div>
      )}

      {/* error */}
      {error && (
        <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/85 p-6 text-center">
          <AlertTriangle className="h-8 w-8 text-warn" aria-hidden />
          <p className="max-w-sm text-sm">{t(error)}</p>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => { setError(null); setSigned(null); setReloadKey((k) => k + 1); }}>
              {t("Try again")}
            </Button>
            {canControl && (
              <Button size="sm" onClick={onChangeVideo}>
                {t("Change video")}
              </Button>
            )}
          </div>
        </div>
      )}

      {/* autoplay blocked */}
      {sync.autoplayBlocked && !error && (
        <button onClick={() => void sync.resume()} className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/70 backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-accent text-white shadow-lg">
            <Play className="h-7 w-7 translate-x-0.5" aria-hidden />
          </span>
          <span className="text-sm font-medium">{t("Click to join playback")}</span>
          <span className="text-xs text-muted">{t("Your browser needs a click before it can play the video.")}</span>
        </button>
      )}

      {/* controls */}
      {source !== "none" && (
        <div className={cn("glass-pill absolute inset-x-3 bottom-3 z-20 rounded-[24px] px-4 pb-3 pt-3 transition-opacity [background:linear-gradient(180deg,rgba(255,255,255,0.14),rgba(20,22,44,0.55))]", "opacity-100 md:opacity-0 md:group-hover/stage:opacity-100 md:group-focus-within/stage:opacity-100", fullscreen && "md:opacity-100")}>
          {title && (
            <p className="mb-2 truncate text-[13px] font-medium text-white/90">
              {title} <span className="ml-1 text-xs font-normal text-white/50">· {sourceLabel(source)}</span>
            </p>
          )}
          <Slider
            min={0}
            max={Math.max(1, Math.floor(duration * 10))}
            step={1}
            value={[Math.floor(shown * 10)]}
            disabled={!canControl || !caps.seek || duration === 0}
            onValueChange={(v) => setScrub(v[0] / 10)}
            onValueCommit={(v) => void commitSeek(v[0] / 10)}
            thumbLabel="Seek"
            className={cn(!canControl && "opacity-70")}
          />
          <div className="mt-2 flex items-center gap-2">
            <Button size="iconSm" variant="ghost" className="text-white hover:bg-white/10" disabled={!canControl || !handle} onClick={togglePlay} aria-label={isPlaying ? t("Pause for everyone") : "Play for everyone"}>
              {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
            </Button>
            <span className="text-xs tabular-nums text-white/80">
              {formatTime(shown)} / {formatTime(duration)}
            </span>
            {!canControl && <span className="ml-1 hidden text-[11px] text-white/50 sm:inline">{t("Only the host controls playback")}</span>}
            <div className="ml-auto flex items-center gap-1">
              {canControl && caps.rate && (
                <select
                  aria-label={t("Playback speed for everyone")}
                  value={playback?.rate ?? 1}
                  onChange={(e) => void actions.control({ type: "rate", rate: Number(e.target.value) })}
                  className="h-8 rounded-lg border border-white/10 bg-black/40 px-1.5 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {RATES.map((r) => (
                    <option key={r} value={r}>
                      {r}x
                    </option>
                  ))}
                </select>
              )}
              <Button size="iconSm" variant="ghost" className="text-white hover:bg-white/10" onClick={() => setMuted((m) => !m)} aria-label={muted ? t("Unmute") : t("Mute")}>
                <VolIcon className="h-5 w-5" />
              </Button>
              <div className="hidden w-20 sm:block">
                <Slider min={0} max={100} value={[muted ? 0 : Math.round(volume * 100)]} onValueChange={(v) => { setMuted(false); setVolume(v[0] / 100); }} thumbLabel={t("Volume")} />
              </div>
              <Button size="iconSm" variant="ghost" className="text-white hover:bg-white/10" onClick={toggleFullscreen} aria-label={fullscreen ? t("Exit full screen") : t("Full screen")}>
                {fullscreen ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function toastError(message: string) {
  toast.error(message);
}
