import { Injectable } from '@nestjs/common';
import { ProviderFactory } from './providers/provider.factory.js';
import type {
  AgentEvent,
  ProviderMessage,
  ToolDefinition,
  ToolExecutorFn,
} from './types.js';

export interface AgentRunConfig {
  messages: ProviderMessage[];
  systemPrompt: string;
  tools: ToolDefinition[];
  executeTool: ToolExecutorFn;
  onEvent?: (event: AgentEvent) => void;
  signal?: AbortSignal;
}

@Injectable()
export class AgentService {
  constructor(private readonly providerFactory: ProviderFactory) {}

  async run(config: AgentRunConfig): Promise<string> {
    const provider = this.providerFactory.getProvider();
    return provider.runAgentLoop(
      config.messages,
      config.systemPrompt,
      config.tools,
      config.executeTool,
      config.onEvent ?? (() => {}),
      config.signal,
    );
  }
}
