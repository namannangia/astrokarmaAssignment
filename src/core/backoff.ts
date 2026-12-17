export interface BackoffOptions {
  initialDelayMs: number;
  maxDelayMs: number;
  maxAttempts: number;
  jitterRatio?: number;
}

export class ExponentialBackoff {
  private attempt = 0;

  constructor(
    private readonly options: BackoffOptions,
    private readonly random: () => number = Math.random,
  ) {}

  get attempts(): number {
    return this.attempt;
  }

  get exhausted(): boolean {
    return this.attempt >= this.options.maxAttempts;
  }

  nextDelay(): number | null {
    if (this.exhausted) {
      return null;
    }
    const { initialDelayMs, maxDelayMs, jitterRatio = 0.2 } = this.options;
    const base = Math.min(maxDelayMs, initialDelayMs * 2 ** this.attempt);
    this.attempt += 1;
    const jitter = base * jitterRatio * (this.random() * 2 - 1);
    return Math.max(0, Math.round(base + jitter));
  }

  reset(): void {
    this.attempt = 0;
  }
}
