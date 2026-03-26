import { randomUUID } from 'node:crypto';
import type { Provider } from './base.js';
import type {
  CortexConfig,
  LLMResponse,
  Message,
  MessagePart,
  StreamEvent,
  ToolCall,
  ToolDefinition,
  TokenUsage,
} from '../types.js';
import { classifyHttpError, classifyNetworkError } from '../errors.js';
import { parseNdjsonStream } from '../streaming.js';

const DEFAULT_BASE_URL = 'http://localhost:11434';

// ── Ollama wire types ────────────────────────────────────────────────────────

interface OllamaChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  images?: string[];
  tool_calls?: OllamaToolCall[];
  tool_name?: string;
}

interface OllamaTool {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

interface OllamaToolCall {
  function: {
    name: string;
    arguments: Record<string, unknown>;
  };
}

interface OllamaChatChunk {
  model: string;
  created_at: string;
  message: {
    role: 'assistant';
    content: string;
    tool_calls?: OllamaToolCall[];
  };
  done: boolean;
  done_reason?: string;
  prompt_eval_count?: number;
  eval_count?: number;
}

// ── Message conversion ───────────────────────────────────────────────────────

function extractText(parts: MessagePart[]): string {
  return parts
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
    .map((p) => p.text)
    .join('');
}

function extractToolCalls(parts: MessagePart[]): OllamaToolCall[] {
  return parts
    .filter((p): p is Extract<MessagePart, { type: 'tool_call' }> => p.type === 'tool_call')
    .map((p) => ({ function: { name: p.name, arguments: p.arguments } }));
}

function toOllamaMessages(messages: Message[], systemPrompt?: string): OllamaChatMessage[] {
  const result: OllamaChatMessage[] = [];

  if (systemPrompt) {
    result.push({ role: 'system', content: systemPrompt });
  }

  for (const msg of messages) {
    if (msg.role === 'user') {
      result.push({ role: 'user', content: extractText(msg.content) });
    } else if (msg.role === 'assistant') {
      const toolCalls = extractToolCalls(msg.content);
      result.push({
        role: 'assistant',
        content: extractText(msg.content),
        ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
      });
    } else if (msg.role === 'tool') {
      const resultPart = msg.content.find((p) => p.type === 'tool_result');
      if (resultPart && resultPart.type === 'tool_result') {
        result.push({
          role: 'tool',
          content: resultPart.content,
          tool_name: resultPart.toolName,
        });
      }
    }
  }

  return result;
}

function toOllamaTools(tools: ToolDefinition[]): OllamaTool[] {
  return tools.map((t) => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters as Record<string, unknown>,
    },
  }));
}

// ── Provider ─────────────────────────────────────────────────────────────────

export class OllamaProvider implements Provider {
  async *stream(
    messages: Message[],
    tools: ToolDefinition[],
    config: CortexConfig,
    signal?: AbortSignal,
  ): AsyncGenerator<StreamEvent> {
    const baseUrl = (config.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '').replace(/\/v1$/i, '');
    const url = `${baseUrl}/api/chat`;

    const body = {
      model: config.model,
      messages: toOllamaMessages(messages, config.systemPrompt),
      stream: true,
      ...(tools.length > 0 ? { tools: toOllamaTools(tools) } : {}),
      options: {
        num_ctx: 65536,
        ...(config.temperature !== undefined ? { temperature: config.temperature } : {}),
        ...(config.maxTokens !== undefined ? { num_predict: config.maxTokens } : {}),
      },
    };

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal,
      });
    } catch (err) {
      throw classifyNetworkError('ollama', err instanceof Error ? err : new Error(String(err)));
    }

    if (!response.ok) {
      const text = await response.text().catch(() => 'unknown error');
      throw classifyHttpError('ollama', response.status, text);
    }

    if (!response.body) {
      throw classifyNetworkError('ollama', new Error('empty response body'));
    }

    const reader = response.body.getReader();
    let accumulatedContent = '';
    const accumulatedToolCalls: OllamaToolCall[] = [];
    let finalChunk: OllamaChatChunk | undefined;

    for await (const chunk of parseNdjsonStream<OllamaChatChunk>(reader)) {
      if (chunk.message?.content) {
        accumulatedContent += chunk.message.content;
        yield { type: 'text_delta', text: chunk.message.content };
      }

      // Ollama sends tool_calls in intermediate (done:false) chunks, not the final chunk
      if (chunk.message?.tool_calls) {
        accumulatedToolCalls.push(...chunk.message.tool_calls);
      }

      if (chunk.done) {
        finalChunk = chunk;
        break;
      }
    }

    if (!finalChunk) {
      throw classifyNetworkError('ollama', new Error('stream ended without final chunk'));
    }

    const toolCalls: ToolCall[] = accumulatedToolCalls.map((tc) => ({
      id: `ollama_${randomUUID()}`,
      name: tc.function.name,
      arguments: tc.function.arguments,
    }));

    const usage: TokenUsage = {
      inputTokens: finalChunk.prompt_eval_count ?? 0,
      outputTokens: finalChunk.eval_count ?? 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    };

    yield { type: 'usage', usage };

    const llmResponse: LLMResponse = {
      content: accumulatedContent,
      toolCalls,
      stopReason: toolCalls.length > 0 ? 'tool_use' : 'end_turn',
      usage,
    };

    yield { type: 'done', response: llmResponse };
  }
}
