import { describe, expect, it } from "vitest";
import {
  applyControl,
  applyVideoChange,
  currentPosition,
  estimateOffset,
  initialPlayback,
  planCorrection,
  shouldApplySnapshot,
} from "@/lib/shared/playback";

const T0 = 1_000_000;
const withVideo = () => applyVideoChange(initialPlayback(T0), { source: "youtube", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", videoId: "dQw4w9WgXcQ" }, T0, "host");

describe("playback state machine", () => {
  it("rejects control before a video is chosen", () => {
    const r = applyControl(initialPlayback(T0), { type: "play" }, T0, "host");
    expect(r.ok).toBe(false);
  });

  it("derives position while playing and freezes when paused", () => {
    let s = withVideo();
    const play = applyControl(s, { type: "play" }, T0, "host");
    expect(play.ok).toBe(true);
    if (!play.ok) return;
    s = play.state;
    expect(currentPosition(s, T0 + 10_000)).toBeCloseTo(10, 5);
    const pause = applyControl(s, { type: "pause" }, T0 + 10_000, "host");
    if (!pause.ok) throw new Error("pause failed");
    expect(pause.state.isPlaying).toBe(false);
    expect(currentPosition(pause.state, T0 + 99_000)).toBeCloseTo(10, 5);
  });

  it("seek moves the anchor and keeps playing state", () => {
    const play = applyControl(withVideo(), { type: "play" }, T0, "host");
    if (!play.ok) throw new Error();
    const seek = applyControl(play.state, { type: "seek", position: 120 }, T0 + 5_000, "host");
    if (!seek.ok) throw new Error();
    expect(seek.state.isPlaying).toBe(true);
    expect(currentPosition(seek.state, T0 + 7_000)).toBeCloseTo(122, 5);
  });

  it("rate changes keep the position continuous", () => {
    const play = applyControl(withVideo(), { type: "play" }, T0, "host");
    if (!play.ok) throw new Error();
    const fast = applyControl(play.state, { type: "rate", rate: 2 }, T0 + 10_000, "host");
    if (!fast.ok) throw new Error();
    expect(currentPosition(fast.state, T0 + 10_000)).toBeCloseTo(10, 5);
    expect(currentPosition(fast.state, T0 + 15_000)).toBeCloseTo(20, 5);
  });

  it("bumps version on every accepted mutation", () => {
    let s = withVideo();
    const v0 = s.version;
    for (const a of [{ type: "play" as const }, { type: "seek" as const, position: 5 }, { type: "pause" as const }]) {
      const r = applyControl(s, a, T0, "host");
      if (!r.ok) throw new Error();
      s = r.state;
    }
    expect(s.version).toBe(v0 + 3);
  });

  it("rejects invalid positions and rates", () => {
    const s = withVideo();
    for (const position of [-1, Number.NaN, Number.POSITIVE_INFINITY, 1e9]) {
      expect(applyControl(s, { type: "seek", position }, T0, "h").ok).toBe(false);
    }
    expect(applyControl(s, { type: "rate", rate: 9 }, T0, "h").ok).toBe(false);
  });

  it("changing the video resets position and pauses", () => {
    const play = applyControl(withVideo(), { type: "play" }, T0, "host");
    if (!play.ok) throw new Error();
    const changed = applyVideoChange(play.state, { source: "direct", url: "https://cdn.example.com/a.mp4" }, T0 + 1000, "host");
    expect(changed.isPlaying).toBe(false);
    expect(changed.position).toBe(0);
    expect(changed.videoSource).toBe("direct");
    expect(changed.version).toBeGreaterThan(play.state.version);
  });
});

describe("drift correction", () => {
  it("ignores tiny drift", () => {
    expect(planCorrection(10.1, 10, 1)).toEqual({ kind: "none" });
  });
  it("nudges rate for moderate drift (ahead -> slow down, behind -> speed up)", () => {
    const ahead = planCorrection(11, 10, 1);
    const behind = planCorrection(9, 10, 1);
    expect(ahead.kind).toBe("nudge");
    expect(behind.kind).toBe("nudge");
    if (ahead.kind === "nudge" && behind.kind === "nudge") {
      expect(ahead.rate).toBeLessThan(1);
      expect(behind.rate).toBeGreaterThan(1);
    }
  });
  it("seeks for large drift", () => {
    expect(planCorrection(30, 10, 1)).toEqual({ kind: "seek", to: 10 });
  });
  it("seeks (never nudges) when the player cannot change rate smoothly", () => {
    const c = planCorrection(11, 10, 1, { tolerance: 0.35, nudgeLimit: 1.5, canNudge: false });
    expect(c.kind).toBe("seek");
  });
});

describe("clock + loop guards", () => {
  it("estimates clock offset symmetric RTT", () => {
    // client clock is 5s behind the server, RTT 200ms
    const { offset, rtt } = estimateOffset(1000, 6100, 1200);
    expect(rtt).toBe(200);
    expect(offset).toBeCloseTo(5000, 5);
  });
  it("only applies strictly newer snapshots unless forced", () => {
    expect(shouldApplySnapshot(5, 5)).toBe(false);
    expect(shouldApplySnapshot(5, 4)).toBe(false);
    expect(shouldApplySnapshot(5, 6)).toBe(true);
    expect(shouldApplySnapshot(5, 5, true)).toBe(true);
  });
});
