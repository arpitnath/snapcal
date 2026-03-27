import { Injectable } from '@nestjs/common';
import {
  ProviderFactory,
  type ProviderName,
} from './providers/provider.factory.js';
import type {
  AgentEvent,
  ProviderMessage,
  ToolDefinition,
  ToolExecutorFn,
} from './types.js';

export interface AgentRunConfig {
  provider?: ProviderName;
  messages: ProviderMessage[];
  systemPrompt: string;
  tools?: ToolDefinition[];
  executeTool?: ToolExecutorFn;
  onEvent?: (event: AgentEvent) => void;
  signal?: AbortSignal;
}

@Injectable()
export class AgentService {
  constructor(private readonly providerFactory: ProviderFactory) {}

  async run(config: AgentRunConfig): Promise<string> {
    const provider = this.providerFactory.getProvider(config.provider);
    return provider.runAgentLoop(
      config.messages,
      config.systemPrompt,
      config.tools ?? [],
      config.executeTool ?? (() => Promise.resolve('')),
      config.onEvent ?? (() => {}),
      config.signal,
    );
  }
}
