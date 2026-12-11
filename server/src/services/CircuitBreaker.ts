import { ErrorLog } from '../models/ErrorLog.js';

export type CircuitState = 'closed' | 'open' | 'half-open';

export class CircuitBreaker {
  private state: CircuitState = 'closed';
  private failures = 0;
  private openedAt = 0;

  constructor(
    private readonly name: string,
    private readonly failureThreshold = 4,
    private readonly resetTimeoutMs = 45_000
  ) {}

  getState(): CircuitState {
    if (this.state === 'open' && Date.now() - this.openedAt >= this.resetTimeoutMs) {
      this.state = 'half-open';
    }
    return this.state;
  }

  getFailures(): number {
    return this.failures;
  }

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    const current = this.getState();
    if (current === 'open') {
      throw new Error(`Provider circuit open for ${this.name}`);
    }

    try {
      const result = await fn();
      this.failures = 0;
      this.state = 'closed';
      return result;
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        throw err;
      }
      this.failures += 1;
      if (this.failures >= this.failureThreshold || current === 'half-open') {
        this.state = 'open';
        this.openedAt = Date.now();
      }
      const message = err instanceof Error ? err.message : String(err);
      void ErrorLog.create({
        level: 'warn',
        source: `provider:${this.name}`,
        message,
      }).catch(() => {});
      throw err;
    }
  }
}
