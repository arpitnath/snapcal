import type { Provider } from './base.js';
import type { CortexConfig, Message, StreamEvent, ToolDefinition } from '../types.js';
export declare class OpenAIProvider implements Provider {
    stream(messages: Message[], tools: ToolDefinition[], config: CortexConfig, signal?: AbortSignal): AsyncGenerator<StreamEvent>;
}
