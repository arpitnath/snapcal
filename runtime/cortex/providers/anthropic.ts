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
import { parseSseStream } from '../streaming.js';

const DEFAULT_BASE_URL = 'https://api.anthropic.com';
const ANTHROPIC_VERSION = '2023-06-01';
const TOOL_NAME_MAX_LENGTH = 64;

// ── Anthropic wire types ─────────────────────────────────────────────────────

type AnthropicContentBlock =
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean };

interface AnthropicMessage {
  role: 'user' | 'assistant';
  content: AnthropicContentBlock[];
}

interface AnthropicTool {
  name: string;
  description: string;
  input_schema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
  cache_control?: { type: 'ephemeral' };
}

type AnthropicSSEEvent =
  | {
      type: 'message_start';
      message: {
        usage: {
          input_tokens: number;
          output_tokens: number;
          cache_read_input_tokens?: number;
          cache_creation_input_tokens?: number;
        };
      };
    }
  | {
      type: 'content_block_start';
      index: number;
      content_block:
        | { type: 'text'; text: string }
        | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> };
    }
  | {
      type: 'content_block_delta';
      index: number;
      delta: { type: 'text_delta'; text: string } | { type: 'input_json_delta'; partial_json: string };
    }
  | { type: 'content_block_stop'; index: number }
  | {
      type: 'message_delta';
      delta: { stop_reason: string };
      usage: { output_tokens: number };
    }
  | { type: 'message_stop' };

// ── Message conversion ───────────────────────────────────────────────────────

function sanitizeToolName(name: string): string {
  return name.length > TOOL_NAME_MAX_LENGTH ? name.slice(0, TOOL_NAME_MAX_LENGTH) : name;
}

function extractText(parts: MessagePart[]): string {
  return parts
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
    .map((p) => p.text)
    .join('');
}

function toAnthropicMessages(messages: Message[]): AnthropicMessage[] {
  const result: AnthropicMessage[] = [];

  let i = 0;
  while (i < messages.length) {
    const msg = messages[i];

    if (msg.role === 'user') {
      const contentBlocks: AnthropicContentBlock[] = [];
      for (const part of msg.content) {
        if (part.type === 'text') {
          contentBlocks.push({ type: 'text', text: part.text });
        } else if ((part as any).type === 'image' && (part as any).source) {
          // Vision support: pass image content blocks through to Anthropic
          contentBlocks.push({
            type: 'image',
            source: (part as any).source,
          } as any);
        }
      }
      if (contentBlocks.length === 0) {
        contentBlocks.push({ type: 'text', text: extractText(msg.content) });
      }
      result.push({ role: 'user', content: contentBlocks });
      i++;
    } else if (msg.role === 'assistant') {
      const blocks: AnthropicContentBlock[] = [];
      const text = extractText(msg.content);
      if (text) blocks.push({ type: 'text', text });

      for (const part of msg.content) {
        if (part.type === 'tool_call') {
          blocks.push({
            type: 'tool_use',
            id: part.id,
            name: sanitizeToolName(part.name),
            input: part.arguments,
          });
        }
      }

      result.push({ role: 'assistant', content: blocks });
      i++;
    } else if (msg.role === 'tool') {
      // Group consecutive tool messages into a single user message
      const toolResultBlocks: AnthropicContentBlock[] = [];

      while (i < messages.length && messages[i].role === 'tool') {
        const toolMsg = messages[i];
        for (const part of toolMsg.content) {
          if (part.type === 'tool_result') {
            toolResultBlocks.push({
              type: 'tool_result',
              tool_use_id: part.toolCallId,
              content: part.content,
              ...(part.isError ? { is_error: true } : {}),
            });
          }
        }
        i++;
      }

      if (toolResultBlocks.length > 0) {
        result.push({ role: 'user', content: toolResultBlocks });
      }
    } else {
      i++;
    }
  }

  return result;
}

function toAnthropicTools(tools: ToolDefinition[], caching: boolean): AnthropicTool[] {
  return tools.map((t, idx) => ({
    name: sanitizeToolName(t.name),
    description: t.description,
    input_schema: {
      type: 'object',
      properties: t.parameters.properties as Record<string, unknown>,
      ...(t.parameters.required ? { required: t.parameters.required } : {}),
    },
    ...(caching && idx === tools.length - 1 ? { cache_control: { type: 'ephemeral' } } : {}),
  }));
}

// ── Provider ─────────────────────────────────────────────────────────────────

export class AnthropicProvider implements Provider {
  async *stream(
    messages: Message[],
    tools: ToolDefinition[],
    config: CortexConfig,
    signal?: AbortSignal,
  ): AsyncGenerator<StreamEvent> {
    const baseUrl = (config.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    const url = `${baseUrl}/v1/messages`;
    const apiKey = config.apiKey ?? process.env['ANTHROPIC_API_KEY'] ?? '';
    const caching = config.promptCaching !== false;

    const systemBlocks = config.systemPrompt
      ? [{ type: 'text', text: config.systemPrompt, ...(caching ? { cache_control: { type: 'ephemeral' } } : {}) }]
      : undefined;

    const body: Record<string, unknown> = {
      model: config.model,
      max_tokens: config.maxTokens ?? 8192,
      messages: toAnthropicMessages(messages),
      stream: true,
      ...(systemBlocks ? { system: systemBlocks } : {}),
      ...(tools.length > 0 ? { tools: toAnthropicTools(tools, caching) } : {}),
      ...(config.temperature !== undefined ? { temperature: config.temperature } : {}),
    };

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': ANTHROPIC_VERSION,
    };
    if (caching) {
      headers['anthropic-beta'] = 'prompt-caching-2024-07-31';
    }

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal,
      });
    } catch (err) {
      throw classifyNetworkError('anthropic', err instanceof Error ? err : new Error(String(err)));
    }

    if (!response.ok) {
      const text = await response.text().catch(() => 'unknown error');
      throw classifyHttpError('anthropic', response.status, text);
    }

    if (!response.body) {
      throw classifyNetworkError('anthropic', new Error('empty response body'));
    }

    const reader = response.body.getReader();

    // Track tool_use blocks being assembled
    const toolUseBlocks = new Map<number, { id: string; name: string; jsonBuffer: string }>();

    let accumulatedContent = '';
    let stopReason = 'end_turn';
    let usage: TokenUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };

    for await (const data of parseSseStream(reader)) {
      let event: AnthropicSSEEvent;
      try {
        event = JSON.parse(data) as AnthropicSSEEvent;
      } catch {
        continue;
      }

      if (event.type === 'message_start') {
        usage.inputTokens = event.message.usage.input_tokens;
        usage.outputTokens = event.message.usage.output_tokens;
        usage.cacheReadTokens = event.message.usage.cache_read_input_tokens ?? 0;
        usage.cacheWriteTokens = event.message.usage.cache_creation_input_tokens ?? 0;
      } else if (event.type === 'content_block_start') {
        if (event.content_block.type === 'tool_use') {
          toolUseBlocks.set(event.index, {
            id: event.content_block.id,
            name: event.content_block.name,
            jsonBuffer: '',
          });
        }
      } else if (event.type === 'content_block_delta') {
        const { delta } = event;
        if (delta.type === 'text_delta') {
          accumulatedContent += delta.text;
          yield { type: 'text_delta', text: delta.text };
        } else if (delta.type === 'input_json_delta') {
          const block = toolUseBlocks.get(event.index);
          if (block) block.jsonBuffer += delta.partial_json;
        }
      } else if (event.type === 'message_delta') {
        stopReason = event.delta.stop_reason;
        usage.outputTokens = event.usage.output_tokens;
      }
    }

    const toolCalls: ToolCall[] = [];
    for (const [, block] of [...toolUseBlocks.entries()].sort(([a], [b]) => a - b)) {
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(block.jsonBuffer) as Record<string, unknown>;
      } catch {
        args = { _raw: block.jsonBuffer };
      }
      toolCalls.push({ id: block.id, name: block.name, arguments: args });
      yield { type: 'tool_call', id: block.id, name: block.name, arguments: args };
    }

    yield { type: 'usage', usage };

    const mappedStopReason =
      stopReason === 'tool_use' ? 'tool_use' : stopReason === 'max_tokens' ? 'max_tokens' : 'end_turn';

    const llmResponse: LLMResponse = {
      content: accumulatedContent,
      toolCalls,
      stopReason: mappedStopReason,
      usage,
    };

    yield { type: 'done', response: llmResponse };
  }
}
