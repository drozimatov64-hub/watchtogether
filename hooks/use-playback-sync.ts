"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PlayerHandle } from "@/components/room/players/types";
import { currentPosition, planCorrection, type DriftPolicy } from "@/lib/shared/playback";
import type { PlaybackSnapshot } from "@/lib/shared/protocol";

interface Options {
  handle: PlayerHandle | null;
  playback: PlaybackSnapshot | null;
  serverNow: () => number;
  requestSync: () => Promise<void>;
  /** disable corrections while the player is loading / errored */
  enabled: boolean;
}

/**
 * Applies the server's authoritative playback state to the local player and keeps it aligned.
 *
 * Loop prevention: local player controls are hidden, so the player never emits "user" events.
 * Everything the user does goes through the server and comes back as a versioned snapshot.
 */
export function usePlaybackSync({ handle, playback, serverNow, requestSync, enabled }: Options) {
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [driftSeconds, setDriftSeconds] = useState(0);
  const appliedVersion = useRef(-1);
  const lastHard = useRef(0);
  const playbackRef = useRef(playback);
  playbackRef.current = playback;
  const handleRef = useRef(handle);
  handleRef.current = handle;
  const bufferingRef = useRef(false);
  bufferingRef.current = buffering;

  const apply = useCallback(
    async (pb: PlaybackSnapshot, h: PlayerHandle) => {
      const expected = currentPosition(pb, serverNow());
      const local = h.getTime();
      const dur = h.getDuration();
      const target = dur > 0 ? Math.min(expected, Math.max(0, dur - 0.05)) : expected;

      if (h.supportsRate(pb.rate)) h.setRate(pb.rate);
      if (pb.isPlaying) {
        if (Math.abs(local - target) > 0.35) {
          h.seekTo(target);
          lastHard.current = Date.now();
        }
        const ok = await h.play();
        setAutoplayBlocked(!ok);
      } else {
        h.pause();
        if (Math.abs(local - pb.position) > 0.1) h.seekTo(pb.position);
        setAutoplayBlocked(false);
      }
    },
    [serverNow],
  );

  // Apply every new snapshot version (and when the player becomes ready).
  useEffect(() => {
    if (!enabled || !handle || !playback || playback.videoSource === "none") return;
    appliedVersion.current = playback.version;
    void apply(playback, handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handle, enabled, playback?.version, playback?.videoUrl]);

  // Drift correction loop.
  useEffect(() => {
    if (!enabled || !handle) return;
    const policy: DriftPolicy = { tolerance: 0.35, nudgeLimit: 1.5, canNudge: handle.canNudge };
    const t = setInterval(() => {
      const pb = playbackRef.current;
      const h = handleRef.current;
      if (!pb || !h || !pb.isPlaying || pb.videoSource === "none" || bufferingRef.current || autoplayBlockedRef.current) return;
      if (Date.now() - lastHard.current < 1500) return; // let a seek settle before measuring again
      const dur = h.getDuration();
      const expected = currentPosition(pb, serverNow());
      if (dur > 0 && expected >= dur - 0.3) return; // reached the end
      const local = h.getTime();
      setDriftSeconds(local - expected);
      if (!h.isPlaying()) {
        void h.play().then((ok) => setAutoplayBlocked(!ok));
        return;
      }
      const c = planCorrection(local, expected, pb.rate, policy);
      if (c.kind === "seek") {
        h.seekTo(c.to);
        lastHard.current = Date.now();
        if (h.getRate() !== pb.rate && h.supportsRate(pb.rate)) h.setRate(pb.rate);
      } else if (c.kind === "nudge") {
        if (h.getRate() !== c.rate) h.setRate(c.rate);
      } else if (h.getRate() !== pb.rate && h.supportsRate(pb.rate)) {
        h.setRate(pb.rate);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [handle, enabled, serverNow]);

  const autoplayBlockedRef = useRef(autoplayBlocked);
  autoplayBlockedRef.current = autoplayBlocked;

  // Resync when the tab becomes visible again (browsers throttle hidden tabs).
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible") void requestSync();
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onVis);
    };
  }, [requestSync]);

  /** Called from a real user gesture to satisfy the browser's autoplay policy. */
  const resume = useCallback(async () => {
    const h = handleRef.current;
    const pb = playbackRef.current;
    if (!h || !pb) return;
    await requestSync();
    const fresh = playbackRef.current ?? pb;
    h.seekTo(currentPosition(fresh, serverNow()));
    const ok = fresh.isPlaying ? await h.play() : true;
    setAutoplayBlocked(!ok);
  }, [requestSync, serverNow]);

  return { autoplayBlocked, buffering, setBuffering, driftSeconds, resume };
}
