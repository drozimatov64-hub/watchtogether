"use client";
import { useEffect, useRef } from "react";
import type { PlayerEvents, PlayerHandle } from "./types";
import { useT } from "@/lib/i18n/client";

export function HtmlPlayer({ src, events, volume, muted }: { src: string; events: PlayerEvents; volume: number; muted: boolean }) {
  const t = useT();
  const ref = useRef<HTMLVideoElement>(null);
  const evRef = useRef(events);
  evRef.current = events;

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.volume = volume;
    v.muted = muted;
    const handle: PlayerHandle = {
      async play() {
        try {
          await v.play();
          return true;
        } catch {
          return false;
        }
      },
      pause: () => v.pause(),
      seekTo: (t) => {
        try {
          v.currentTime = Math.max(0, t);
        } catch {
          /* metadata not ready yet */
        }
      },
      setRate: (r) => {
        v.playbackRate = r;
        return true;
      },
      getRate: () => v.playbackRate,
      getTime: () => v.currentTime,
      getDuration: () => (Number.isFinite(v.duration) ? v.duration : 0),
      isPlaying: () => !v.paused && !v.ended && v.readyState > 2,
      setVolume: (x) => (v.volume = Math.min(1, Math.max(0, x))),
      setMuted: (m) => (v.muted = m),
      supportsRate: (r) => r >= 0.25 && r <= 4,
      canNudge: true,
    };
    const onReady = () => {
      evRef.current.onDuration(handle.getDuration());
      evRef.current.onReady(handle);
    };
    const onWaiting = () => evRef.current.onBuffering(true);
    const onPlaying = () => evRef.current.onBuffering(false);
    const onEnded = () => evRef.current.onEnded();
    const onError = () => {
      const code = v.error?.code;
      evRef.current.onError(
        code === 4 ? "This video format or link isn't supported by your browser." : code === 2 ? "A network problem interrupted the video." : "This video couldn't be loaded. The link may be broken or blocked.",
      );
    };
    const onDur = () => evRef.current.onDuration(handle.getDuration());
    v.addEventListener("loadedmetadata", onReady, { once: true });
    v.addEventListener("durationchange", onDur);
    v.addEventListener("waiting", onWaiting);
    v.addEventListener("stalled", onWaiting);
    v.addEventListener("playing", onPlaying);
    v.addEventListener("canplay", onPlaying);
    v.addEventListener("seeked", onPlaying);
    v.addEventListener("ended", onEnded);
    v.addEventListener("error", onError);
    if (v.readyState >= 1) onReady();
    return () => {
      v.removeEventListener("loadedmetadata", onReady);
      v.removeEventListener("durationchange", onDur);
      v.removeEventListener("waiting", onWaiting);
      v.removeEventListener("stalled", onWaiting);
      v.removeEventListener("playing", onPlaying);
      v.removeEventListener("canplay", onPlaying);
      v.removeEventListener("seeked", onPlaying);
      v.removeEventListener("ended", onEnded);
      v.removeEventListener("error", onError);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  useEffect(() => {
    if (ref.current) ref.current.volume = volume;
  }, [volume]);
  useEffect(() => {
    if (ref.current) ref.current.muted = muted;
  }, [muted]);

  return <video ref={ref} src={src} playsInline preload="auto" disablePictureInPicture={false} className="h-full w-full bg-black object-contain" aria-label={t("Shared video")} />;
}
