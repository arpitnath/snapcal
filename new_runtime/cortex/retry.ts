import type { StreamEvent, RetryConfig } from './types.js';
import { ClassifiedProviderError } from './types.js';

const DEFAULT_CONFIG: RetryConfig = {
  maxRetries: 3,
  baseDelayMs: 1000,
  maxDelayMs: 8000,
  retryableCategories: ['rate_limit', 'timeout', 'server', 'network'],
};

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function computeBackoff(attempt: number, baseMs: number, maxMs: number): number {
  const backoff = baseMs * Math.pow(2, attempt);
  const jitter = backoff * 0.1 * Math.random();
  return Math.min(backoff + jitter, maxMs);
}

export class RetryPolicy {
  private readonly config: RetryConfig;

  constructor(config?: Partial<RetryConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  async *wrapStream(
    factory: () => AsyncGenerator<StreamEvent>,
  ): AsyncGenerator<StreamEvent> {
    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= this.config.maxRetries; attempt++) {
      try {
        yield* factory();
        return;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));

        if (err instanceof ClassifiedProviderError) {
          if (!this.config.retryableCategories.includes(err.category)) {
            throw err;
          }
        }

        if (attempt >= this.config.maxRetries) {
          throw lastError;
        }

        const backoffMs = computeBackoff(attempt, this.config.baseDelayMs, this.config.maxDelayMs);
        yield { type: 'status', message: `Retrying in ${Math.round(backoffMs / 1000)}s (attempt ${attempt + 2}/${this.config.maxRetries + 1})...` };
        await delay(backoffMs);
      }
    }

    throw lastError ?? new Error('Retry exhausted');
  }
}
