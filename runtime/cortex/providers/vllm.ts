import { OpenAIProvider } from './openai.js';
import type { Provider } from './base.js';
import type { CortexConfig, Message, StreamEvent, ToolDefinition } from '../types.js';

const DEFAULT_BASE_URL = 'http://localhost:8000/v1';

export class VllmProvider implements Provider {
  private openai = new OpenAIProvider();

  async *stream(
    messages: Message[],
    tools: ToolDefinition[],
    config: CortexConfig,
    signal?: AbortSignal,
  ): AsyncGenerator<StreamEvent> {
    const vllmConfig: CortexConfig = {
      ...config,
      provider: 'vllm',
      baseUrl: config.baseUrl ?? process.env['OPENAI_BASE_URL'] ?? DEFAULT_BASE_URL,
      apiKey: config.apiKey ?? 'no-key-required',
    };

    yield* this.openai.stream(messages, tools, vllmConfig, signal);
  }
}
