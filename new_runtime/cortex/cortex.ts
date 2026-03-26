import type { Provider } from './providers/base.js';
import { OllamaProvider } from './providers/ollama.js';
import { OpenAIProvider } from './providers/openai.js';
import { AnthropicProvider } from './providers/anthropic.js';
import { VllmProvider } from './providers/vllm.js';
import type {
  CortexConfig,
  LLMResponse,
  Message,
  StreamEvent,
  StreamOptions,
  ToolDefinition,
} from './types.js';

export class Cortex {
  private readonly provider: Provider;
  private readonly config: CortexConfig;

  constructor(config: CortexConfig) {
    this.config = config;
    this.provider = Cortex.buildProvider(config.provider);
  }

  private static buildProvider(type: CortexConfig['provider']): Provider {
    switch (type) {
      case 'ollama':
        return new OllamaProvider();
      case 'openai':
        return new OpenAIProvider();
      case 'anthropic':
        return new AnthropicProvider();
      case 'vllm':
        return new VllmProvider();
    }
  }

  async *stream(messages: Message[], options?: StreamOptions): AsyncGenerator<StreamEvent> {
    const tools: ToolDefinition[] = options?.tools ?? [];
    const effectiveConfig: CortexConfig = options?.systemPrompt
      ? { ...this.config, systemPrompt: options.systemPrompt }
      : this.config;

    yield* this.provider.stream(messages, tools, effectiveConfig, options?.signal);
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
