import { Cortex } from './cortex.js';
import { RetryPolicy } from './retry.js';
import type {
  CortexConfig,
  LLMResponse,
  Message,
  StreamEvent,
  StreamOptions,
  Streamable,
} from './types.js';

export class ResilientCortex implements Streamable {
  private readonly primary: Cortex;
  private readonly fallback: Cortex | null;
  private readonly retryPolicy: RetryPolicy;

  constructor(config: CortexConfig) {
    this.primary = new Cortex(config);
    this.retryPolicy = new RetryPolicy(config.retry);

    if (config.fallback) {
      this.fallback = new Cortex({
        provider: config.fallback.provider,
        model: config.fallback.model,
        baseUrl: config.fallback.baseUrl,
        apiKey: config.fallback.apiKey,
        maxTokens: config.maxTokens,
        temperature: config.temperature,
      });
    } else {
      this.fallback = null;
    }
  }

  async *stream(messages: Message[], options?: StreamOptions): AsyncGenerator<StreamEvent> {
    try {
      yield* this.retryPolicy.wrapStream(() => this.primary.stream(messages, options));
    } catch (primaryError) {
      if (!this.fallback) throw primaryError;

      yield { type: 'status', message: 'Primary provider failed, switching to fallback...' };

      try {
        yield* this.retryPolicy.wrapStream(() => this.fallback!.stream(messages, options));
      } catch {
        throw primaryError;
      }
    }
  }

  async generate(messages: Message[], options?: StreamOptions): Promise<LLMResponse> {
    let response: LLMResponse | undefined;

    for await (const event of this.stream(messages, options)) {
      if (event.type === 'done') {
        response = event.response;
      }
    }

    if (!response) {
      throw new Error('Stream ended without a final response');
    }

    return response;
  }
}
