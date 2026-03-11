type BreakerState = "closed" | "open" | "half-open";

export class CircuitBreaker {
  private state: BreakerState = "closed";
  private failures = 0;
  private openedAt = 0;

  constructor(
    private readonly source: string,
    private readonly failureThreshold = 5,
    private readonly openCooldownMs = 15_000,
    private readonly onTrip?: (source: string) => void,
  ) {}

  private allowRequest(): boolean {
    if (this.state === "closed") return true;
    if (this.state === "open") {
      if (Date.now() - this.openedAt > this.openCooldownMs) {
        this.state = "half-open";
        return true;
      }
      return false;
    }
    return true;
  }

  private onSuccess(): void {
    this.failures = 0;
    this.state = "closed";
  }

  private onFailure(): void {
    this.failures += 1;
    if (this.failures >= this.failureThreshold) {
      this.state = "open";
      this.openedAt = Date.now();
      if (this.onTrip) this.onTrip(this.source);
    } else if (this.state === "half-open") {
      this.state = "open";
      this.openedAt = Date.now();
      if (this.onTrip) this.onTrip(this.source);
    }
  }

  async execute<T>(operation: () => Promise<T>): Promise<T> {
    if (!this.allowRequest()) {
      throw new Error(`[${this.source}] circuit breaker aberto`);
    }
    try {
      const out = await operation();
      this.onSuccess();
      return out;
    } catch (err) {
      this.onFailure();
      throw err;
    }
  }
}
