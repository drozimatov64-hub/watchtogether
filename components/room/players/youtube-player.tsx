"use client";
import { useEffect, useRef } from "react";
import type { PlayerEvents, PlayerHandle } from "./types";
import { useT } from "@/lib/i18n/client";

/* Minimal typings for the parts of the YouTube IFrame API we use. */
interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(s: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  setPlaybackRate(r: number): void;
  getPlaybackRate(): number;
  getAvailablePlaybackRates(): number[];
  setVolume(v: number): void;
  mute(): void;
  unMute(): void;
  getVideoData(): { title?: string };
  destroy(): void;
}
interface YTNamespace {
  Player: new (el: HTMLElement, opts: Record<string, unknown>) => YTPlayer;
  PlayerState: { UNSTARTED: -1; ENDED: 0; PLAYING: 1; PAUSED: 2; BUFFERING: 3; CUED: 5 };
}
declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YTNamespace> | null = null;
function loadYouTubeApi(): Promise<YTNamespace> {
  const t = useT();
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        if (window.YT) resolve(window.YT);
      };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.async = true;
      s.onerror = () => {
        apiPromise = null;
        reject(new Error("YouTube player failed to load"));
      };
      document.head.appendChild(s);
    });
  }
  return apiPromise;
}

const ERRORS: Record<number, string> = {
  2: "That YouTube link looks invalid.",
  5: "YouTube couldn't play this video in your browser.",
  100: "This YouTube video was removed or is private.",
  101: "The owner of this video doesn't allow it to be played outside YouTube.",
  150: "The owner of this video doesn't allow it to be played outside YouTube.",
};

export function YouTubePlayer({ videoId, events, volume, muted }: { videoId: string; events: PlayerEvents; volume: number; muted: boolean }) {
  const t = useT();
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const evRef = useRef(events);
  evRef.current = events;
  const volRef = useRef({ volume, muted });
  volRef.current = { volume, muted };

  useEffect(() => {
    let cancelled = false;
    let player: YTPlayer | null = null;
    const mount = document.createElement("div");
    hostRef.current?.appendChild(mount);

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return;
        player = new YT.Player(mount, {
          videoId,
          width: "100%",
          height: "100%",
          playerVars: { controls: 0, disablekb: 1, rel: 0, modestbranding: 1, playsinline: 1, fs: 0, iv_load_policy: 3, enablejsapi: 1, origin: window.location.origin },
          events: {
            onReady: () => {
              if (cancelled || !player) return;
              playerRef.current = player;
              const p = player;
              p.setVolume(Math.round(volRef.current.volume * 100));
              if (volRef.current.muted) p.mute();
              let playPromiseResolve: ((ok: boolean) => void) | null = null;
              const handle: PlayerHandle = {
                play: () =>
                  new Promise<boolean>((resolve) => {
                    playPromiseResolve = resolve;
                    p.playVideo();
                    setTimeout(() => {
                      if (playPromiseResolve === resolve) {
                        playPromiseResolve = null;
                        resolve(p.getPlayerState() === YT.PlayerState.PLAYING || p.getPlayerState() === YT.PlayerState.BUFFERING);
                      }
                    }, 1500);
                  }),
                pause: () => p.pauseVideo(),
                seekTo: (t) => p.seekTo(Math.max(0, t), true),
                setRate: (r) => {
                  if (!p.getAvailablePlaybackRates().includes(r)) return false;
                  p.setPlaybackRate(r);
                  return true;
                },
                getRate: () => p.getPlaybackRate(),
                getTime: () => p.getCurrentTime() || 0,
                getDuration: () => p.getDuration() || 0,
                isPlaying: () => p.getPlayerState() === YT.PlayerState.PLAYING,
                setVolume: (v) => p.setVolume(Math.round(Math.min(1, Math.max(0, v)) * 100)),
                setMuted: (m) => (m ? p.mute() : p.unMute()),
                supportsRate: (r) => p.getAvailablePlaybackRates().includes(r),
                canNudge: false, // YouTube only exposes coarse speed steps, so drift is corrected by seeking
              };
              (p as unknown as { __resolvePlay?: (ok: boolean) => void }).__resolvePlay = (ok) => {
                playPromiseResolve?.(ok);
                playPromiseResolve = null;
              };
              evRef.current.onDuration(p.getDuration());
              const title = p.getVideoData()?.title;
              if (title) evRef.current.onTitle?.(title);
              evRef.current.onReady(handle);
            },
            onStateChange: (e: { data: number }) => {
              const S = YT.PlayerState;
              if (e.data === S.BUFFERING) evRef.current.onBuffering(true);
              else evRef.current.onBuffering(false);
              if (e.data === S.PLAYING) {
                (playerRef.current as unknown as { __resolvePlay?: (ok: boolean) => void } | null)?.__resolvePlay?.(true);
                const d = playerRef.current?.getDuration();
                if (d) evRef.current.onDuration(d);
                const title = playerRef.current?.getVideoData()?.title;
                if (title) evRef.current.onTitle?.(title);
              }
              if (e.data === S.ENDED) evRef.current.onEnded();
            },
            onError: (e: { data: number }) => evRef.current.onError(ERRORS[e.data] ?? "YouTube couldn't play this video."),
          },
        });
      })
      .catch(() => evRef.current.onError("The YouTube player couldn't be loaded. Check your connection or any blockers."));

    return () => {
      cancelled = true;
      try {
        player?.destroy();
      } catch {
        /* already gone */
      }
      playerRef.current = null;
      mount.remove();
    };
  }, [videoId]);

  useEffect(() => {
    const p = playerRef.current;
    if (!p) return;
    p.setVolume(Math.round(volume * 100));
  }, [volume]);
  useEffect(() => {
    const p = playerRef.current;
    if (!p) return;
    if (muted) p.mute();
    else p.unMute();
  }, [muted]);

  // Pointer events are disabled: all interaction goes through WatchTogether's own synchronized controls.
  return <div ref={hostRef} className="pointer-events-none h-full w-full [&_iframe]:h-full [&_iframe]:w-full" aria-label={t("Shared YouTube video")} />;
}
