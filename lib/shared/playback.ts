/**
 * Server-authoritative playback model.
 *
 * The server stores ONE state per room: (isPlaying, position, rate) valid at `anchorMs` (server clock).
 * The current position is derived, never stored per tick:
 *     position(now) = isPlaying ? position + (now - anchorMs)/1000 * rate : position
 * Every mutation bumps `version`. Clients ignore snapshots older than the version they already applied,
 * which (together with local suppression of remote-caused player events) prevents event loops.
 */
import type { VideoSource } from "./video";

export interface PlaybackState {
  videoSource: VideoSource | "none";
  videoUrl: string | null;
  videoId: string | null;
  videoTitle: string | null;
  isPlaying: boolean;
  position: number; // seconds, valid at anchorMs
  rate: number;
  version: number;
  anchorMs: number; // server epoch ms at which `position` is valid
  updatedBy: string | null;
}

export const MAX_POSITION_SECONDS = 60 * 60 * 24; // 24h sanity bound
export const ALLOWED_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

export function initialPlayback(nowMs: number): PlaybackState {
  return {
    videoSource: "none",
    videoUrl: null,
    videoId: null,
    videoTitle: null,
    isPlaying: false,
    position: 0,
    rate: 1,
    version: 0,
    anchorMs: nowMs,
    updatedBy: null,
  };
}

export function currentPosition(s: PlaybackState, nowMs: number): number {
  if (!s.isPlaying) return s.position;
  const elapsed = Math.max(0, nowMs - s.anchorMs) / 1000;
  return Math.max(0, s.position + elapsed * s.rate);
}

export type ControlAction =
  | { type: "play"; position?: number }
  | { type: "pause"; position?: number }
  | { type: "seek"; position: number }
  | { type: "rate"; rate: number };

export type ControlResult = { ok: true; state: PlaybackState } | { ok: false; code: string; message: string };

function validPosition(p: unknown): p is number {
  return typeof p === "number" && Number.isFinite(p) && p >= 0 && p <= MAX_POSITION_SECONDS;
}

/** Pure reducer: validates the action and returns the next authoritative state. */
export function applyControl(s: PlaybackState, action: ControlAction, nowMs: number, actorId: string): ControlResult {
  if (s.videoSource === "none") {
    return { ok: false, code: "NO_VIDEO", message: "Choose a video first." };
  }
  const here = currentPosition(s, nowMs);

  switch (action.type) {
    case "play": {
      if (action.position !== undefined && !validPosition(action.position)) {
        return { ok: false, code: "BAD_POSITION", message: "Invalid playback position." };
      }
      const position = action.position ?? here;
      return { ok: true, state: next(s, { isPlaying: true, position, anchorMs: nowMs }, actorId) };
    }
    case "pause": {
      if (action.position !== undefined && !validPosition(action.position)) {
        return { ok: false, code: "BAD_POSITION", message: "Invalid playback position." };
      }
      const position = action.position ?? here;
      return { ok: true, state: next(s, { isPlaying: false, position, anchorMs: nowMs }, actorId) };
    }
    case "seek": {
      if (!validPosition(action.position)) {
        return { ok: false, code: "BAD_POSITION", message: "Invalid playback position." };
      }
      return { ok: true, state: next(s, { position: action.position, anchorMs: nowMs }, actorId) };
    }
    case "rate": {
      if (!ALLOWED_RATES.includes(action.rate)) {
        return { ok: false, code: "BAD_RATE", message: "Unsupported playback speed." };
      }
      // re-anchor so the position stays continuous across the rate change
      return { ok: true, state: next(s, { rate: action.rate, position: here, anchorMs: nowMs }, actorId) };
    }
  }
}

export function applyVideoChange(
  s: PlaybackState,
  video: { source: VideoSource; url: string; videoId?: string | null; title?: string | null },
  nowMs: number,
  actorId: string,
): PlaybackState {
  return next(
    s,
    {
      videoSource: video.source,
      videoUrl: video.url,
      videoId: video.videoId ?? null,
      videoTitle: video.title ?? null,
      isPlaying: false,
      position: 0,
      rate: 1,
      anchorMs: nowMs,
    },
    actorId,
  );
}

function next(s: PlaybackState, patch: Partial<PlaybackState>, actorId: string): PlaybackState {
  return { ...s, ...patch, version: s.version + 1, updatedBy: actorId };
}

// ---------------------------------------------------------------------------
// Client-side helpers (pure, so they are unit-tested)
// ---------------------------------------------------------------------------

/** Estimated server clock = local clock + offset (offset measured with time:ping, NTP-style). */
export function estimateOffset(clientSendMs: number, serverMs: number, clientRecvMs: number): { offset: number; rtt: number } {
  const rtt = clientRecvMs - clientSendMs;
  const offset = serverMs + rtt / 2 - clientRecvMs;
  return { offset, rtt };
}

export type Correction =
  | { kind: "none" }
  | { kind: "nudge"; rate: number } // gently speed up / slow down
  | { kind: "seek"; to: number };

export interface DriftPolicy {
  /** below this drift (seconds) we do nothing */
  tolerance: number;
  /** below this drift we nudge the playback rate instead of seeking */
  nudgeLimit: number;
  /** can the player change rate smoothly? (HTML5 yes, YouTube only coarse steps) */
  canNudge: boolean;
}

export const DEFAULT_DRIFT_POLICY: DriftPolicy = { tolerance: 0.35, nudgeLimit: 1.5, canNudge: true };

/**
 * Decide how to correct local playback.
 * drift > 0 means the local player is AHEAD of the expected position.
 */
export function planCorrection(localPos: number, expectedPos: number, baseRate: number, policy: DriftPolicy = DEFAULT_DRIFT_POLICY): Correction {
  const drift = localPos - expectedPos;
  const abs = Math.abs(drift);
  if (abs <= policy.tolerance) return { kind: "none" };
  if (policy.canNudge && abs <= policy.nudgeLimit) {
    return { kind: "nudge", rate: Number((baseRate * (drift > 0 ? 0.93 : 1.07)).toFixed(3)) };
  }
  return { kind: "seek", to: Math.max(0, expectedPos) };
}

/** Should a snapshot be applied? Prevents stale/duplicate application (loop guard). */
export function shouldApplySnapshot(knownVersion: number, incomingVersion: number, force = false): boolean {
  return force || incomingVersion > knownVersion;
}
