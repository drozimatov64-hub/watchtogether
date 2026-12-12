/** Token-bucket rate limiter (in-memory, per key). Time is injectable for tests. */

export interface Bucket {
  tokens: number;
  updatedAt: number;
}

export class RateLimiter {
  private buckets = new Map<string, Bucket>();

  constructor(
    private readonly capacity: number,
    private readonly refillPerSecond: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Returns true if the action is allowed (and consumes a token). */
  take(key: string, cost = 1): boolean {
    const t = this.now();
    const b = this.buckets.get(key) ?? { tokens: this.capacity, updatedAt: t };
    const elapsed = Math.max(0, (t - b.updatedAt) / 1000);
    b.tokens = Math.min(this.capacity, b.tokens + elapsed * this.refillPerSecond);
    b.updatedAt = t;
    if (b.tokens >= cost) {
      b.tokens -= cost;
      this.buckets.set(key, b);
      return true;
    }
    this.buckets.set(key, b);
    return false;
  }

  /** Drop idle buckets (call periodically). */
  prune(maxIdleMs = 10 * 60 * 1000): void {
    const t = this.now();
    for (const [k, b] of this.buckets) if (t - b.updatedAt > maxIdleMs) this.buckets.delete(k);
  }

  clear(key: string): void {
    this.buckets.delete(key);
  }
}
