import { describe, expect, it } from "vitest";
import { RateLimiter } from "@/lib/shared/rateLimit";

describe("RateLimiter", () => {
  it("allows a burst then blocks, then refills over time", () => {
    let t = 0;
    const rl = new RateLimiter(3, 1, () => t);
    expect([rl.take("a"), rl.take("a"), rl.take("a"), rl.take("a")]).toEqual([true, true, true, false]);
    t += 1000;
    expect(rl.take("a")).toBe(true);
    expect(rl.take("a")).toBe(false);
  });
  it("tracks keys independently", () => {
    const rl = new RateLimiter(1, 0.001, () => 0);
    expect(rl.take("a")).toBe(true);
    expect(rl.take("b")).toBe(true);
    expect(rl.take("a")).toBe(false);
  });
});
