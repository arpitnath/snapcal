export type Role = 'user' | 'assistant' | 'tool';

export interface TextPart {
  type: 'text';
  text: string;
}

export interface ToolCallPart {
  type: 'tool_call';
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface ToolResultPart {
  type: 'tool_result';
  toolCallId: string;
  toolName: string;
  content: string;
  isError?: boolean;
}

export type MessagePart = TextPart | ToolCallPart | ToolResultPart;

export interface Message {
  role: Role;
  content: MessagePart[];
}

export interface JsonSchemaNode {
  type?: string;
  description?: string;
  properties?: Record<string, JsonSchemaNode>;
  required?: string[];
  items?: JsonSchemaNode;
  enum?: unknown[];
  [key: string]: unknown;
}

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, JsonSchemaNode>;
    required?: string[];
  };
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

export type StopReason = 'end_turn' | 'tool_use' | 'max_tokens';

export interface LLMResponse {
  content: string;
  toolCalls: ToolCall[];
  stopReason: StopReason;
  usage: TokenUsage;
}

export type StreamEvent =
  | { type: 'text_delta'; text: string }
  | { type: 'tool_call'; id: string; name: string; arguments: Record<string, unknown> }
  | { type: 'usage'; usage: TokenUsage }
  | { type: 'done'; response: LLMResponse }
  | { type: 'status'; message: string };

export type ProviderType = 'ollama' | 'openai' | 'anthropic' | 'vllm';

export type ErrorCategory =
  | 'rate_limit' | 'auth' | 'billing' | 'format'
  | 'timeout' | 'server' | 'network' | 'unknown';

export class ClassifiedProviderError extends Error {
  constructor(
    public readonly provider: ProviderType,
    public readonly category: ErrorCategory,
    public readonly statusCode: number | null,
    public readonly retryable: boolean,
    cause?: Error,
  ) {
    super(`[${provider}] ${category}${statusCode ? ` (HTTP ${statusCode})` : ''}: ${cause?.message ?? 'unknown'}`);
    this.name = 'ClassifiedProviderError';
    if (cause) this.cause = cause;
  }
}

export interface RetryConfig {
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
  retryableCategories: ErrorCategory[];
}

export interface FallbackConfig {
  provider: ProviderType;
  model: string;
  baseUrl?: string;
  apiKey?: string;
}

export interface ModelSpec {
  contextWindow: number;
  maxOutput: number;
}

export interface CortexConfig {
  provider: ProviderType;
  model: string;
  apiKey?: string;
  baseUrl?: string;
  maxTokens?: number;
  temperature?: number;
  systemPrompt?: string;
  promptCaching?: boolean;
  retry?: RetryConfig;
  fallback?: FallbackConfig;
}

export interface StreamOptions {
  tools?: ToolDefinition[];
  systemPrompt?: string;
  signal?: AbortSignal;
}

export interface Streamable {
  stream(messages: Message[], options?: StreamOptions): AsyncGenerator<StreamEvent>;
  generate(messages: Message[], options?: StreamOptions): Promise<LLMResponse>;
}

export type ToolExecutorFn = (
  name: string,
  args: Record<string, unknown>,
  signal?: AbortSignal,
) => Promise<string>;

export type AgentEvent =
  | { type: 'text_delta'; text: string }
  | { type: 'tool_call'; round: number; name: string; args: Record<string, unknown> }
  | { type: 'tool_result'; name: string; result: string; success: boolean }
  | { type: 'round_complete'; round: number }
  | { type: 'synthesis_start' }
  | { type: 'status'; message: string }
  | { type: 'done'; response: string; rounds: number; usage: TokenUsage };

export interface AgentLoopConfig {
  cortex: Streamable;
  tools: ToolDefinition[];
  executeToolCall: ToolExecutorFn;
  systemPrompt?: string;
  maxRounds?: number;
  maxSameToolCalls?: number;
  maxConsecutiveFailures?: number;
  onEvent?: (event: AgentEvent) => void;
}

export interface AgentRunResult {
  response: string;
  rounds: number;
  usage: TokenUsage;
}

export class ProviderUnavailableError extends Error {
  constructor(provider: ProviderType, cause?: Error) {
    super(`Provider '${provider}' unavailable${cause ? `: ${cause.message}` : ''}`);
    this.name = 'ProviderUnavailableError';
    if (cause) this.cause = cause;
  }
}

export class AgentCircuitBreakerError extends Error {
  constructor(reason: string) {
    super(`Circuit breaker triggered: ${reason}`);
    this.name = 'AgentCircuitBreakerError';
  }
}
