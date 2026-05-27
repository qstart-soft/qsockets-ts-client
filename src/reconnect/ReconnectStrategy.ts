import { ReconnectOptions } from '../types';

export class ReconnectStrategy {
  private options: Required<ReconnectOptions>;
  private attempt = 0;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(options: ReconnectOptions = {}) {
    this.options = {
      enabled: options.enabled ?? true,
      retries: options.retries ?? 10,
      baseDelay: options.baseDelay ?? 1000,
      maxDelay: options.maxDelay ?? 30000,
      jitter: options.jitter ?? true,
    };
  }

  public get currentAttempt(): number {
    return this.attempt;
  }

  public get isEnabled(): boolean {
    return this.options.enabled;
  }

  public get canReconnect(): boolean {
    return this.options.enabled && this.attempt < this.options.retries;
  }

  public getNextDelay(): number {
    let delay = this.options.baseDelay * Math.pow(2, this.attempt);
    delay = Math.min(delay, this.options.maxDelay);

    if (this.options.jitter) {
      delay = delay * (0.5 + Math.random());
    }

    return delay;
  }

  public async schedule(fn: () => Promise<any>): Promise<void> {
    if (!this.canReconnect) {
      throw new Error('Max reconnect attempts reached');
    }

    const delay = this.getNextDelay();
    this.attempt++;

    return new Promise((resolve, reject) => {
      this.timer = setTimeout(async () => {
        this.timer = undefined;
        try {
          await fn();
          resolve();
        } catch (error) {
          reject(error);
        }
      }, delay);
    });
  }

  public reset(): void {
    this.attempt = 0;
    if (this.timer) {
      clearTimeout(this.timer);
    }
  }

  public stop(): void {
    this.reset();
  }
}
