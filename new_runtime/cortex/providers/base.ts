import type { CortexConfig, Message, StreamEvent, ToolDefinition } from '../types.js';

export interface Provider {
  stream(
    messages: Message[],
    tools: ToolDefinition[],
    config: CortexConfig,
    signal?: AbortSignal,
  ): AsyncGenerator<StreamEvent>;
}
