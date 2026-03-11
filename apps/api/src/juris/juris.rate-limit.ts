function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class MinuteRateLimiter {
  private timestamps: number[] = [];

  constructor(private readonly maxPerMinute: number) {}

  async acquire(): Promise<void> {
    const max = Math.max(1, this.maxPerMinute);
    // Sliding window limiter tuned for connector calls.
    for (;;) {
      const now = Date.now();
      this.timestamps = this.timestamps.filter((ts) => now - ts < 60_000);
      if (this.timestamps.length < max) {
        this.timestamps.push(now);
        return;
      }
      const oldest = this.timestamps[0];
      const waitMs = Math.max(20, 60_000 - (now - oldest) + 10);
      await wait(waitMs);
    }
  }
}
