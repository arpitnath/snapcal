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

const DEFAULT_BASE_URL = 'https://api.openai.com/v1';

// ── OpenAI wire types ────────────────────────────────────────────────────────

interface OAIMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }>;
  tool_call_id?: string;
}

interface OAITool {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

interface OAIStreamChunk {
  choices: Array<{
    delta: {
      content?: string | null;
      tool_calls?: Array<{
        index: number;
        id?: string;
        type?: string;
        function?: {
          name?: string;
          arguments?: string;
        };
      }>;
    };
    finish_reason?: string | null;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
  };
}

// ── Message conversion ───────────────────────────────────────────────────────

function extractText(parts: MessagePart[]): string {
  return parts
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
    .map((p) => p.text)
    .join('');
}

function toOpenAIMessages(messages: Message[], systemPrompt?: string): OAIMessage[] {
  const result: OAIMessage[] = [];

  if (systemPrompt) {
    result.push({ role: 'system', content: systemPrompt });
  }

  for (const msg of messages) {
    if (msg.role === 'user') {
      // Check for image content blocks (vision support)
      const hasImage = msg.content.some((p) => (p as any).type === 'image');
      if (hasImage) {
        const contentParts: Array<Record<string, unknown>> = [];
        for (const part of msg.content) {
          if (part.type === 'text') {
            contentParts.push({ type: 'text', text: part.text });
          } else if ((part as any).type === 'image' && (part as any).source) {
            const src = (part as any).source;
            contentParts.push({
              type: 'image_url',
              image_url: { url: `data:${src.media_type};base64,${src.data}` },
            });
          }
        }
        result.push({ role: 'user', content: contentParts as any });
      } else {
        result.push({ role: 'user', content: extractText(msg.content) });
      }
    } else if (msg.role === 'assistant') {
      const toolCallParts = msg.content.filter(
        (p): p is Extract<MessagePart, { type: 'tool_call' }> => p.type === 'tool_call',
      );
      const oaiMsg: OAIMessage = {
        role: 'assistant',
        content: extractText(msg.content) || null,
      };
      if (toolCallParts.length > 0) {
        oaiMsg.tool_calls = toolCallParts.map((p) => ({
          id: p.id,
          type: 'function',
          function: { name: p.name, arguments: JSON.stringify(p.arguments) },
        }));
      }
      result.push(oaiMsg);
    } else if (msg.role === 'tool') {
      const resultPart = msg.content.find((p) => p.type === 'tool_result');
      if (resultPart && resultPart.type === 'tool_result') {
        result.push({
          role: 'tool',
          content: resultPart.content,
          tool_call_id: resultPart.toolCallId,
        });
      }
    }
  }

  return result;
}

function toOpenAITools(tools: ToolDefinition[]): OAITool[] {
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

export class OpenAIProvider implements Provider {
  async *stream(
    messages: Message[],
    tools: ToolDefinition[],
    config: CortexConfig,
    signal?: AbortSignal,
  ): AsyncGenerator<StreamEvent> {
    const baseUrl = (config.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    const url = `${baseUrl}/chat/completions`;
    const apiKey = config.apiKey ?? process.env['OPENAI_API_KEY'] ?? '';

    const isReasoningModel = config.model.startsWith('o') || config.model.includes('gpt-5');

    const body: Record<string, unknown> = {
      model: config.model,
      messages: toOpenAIMessages(messages, config.systemPrompt),
      stream: true,
      stream_options: { include_usage: true },
      ...(tools.length > 0 ? { tools: toOpenAITools(tools), tool_choice: 'auto' } : {}),
      ...(!isReasoningModel && config.temperature !== undefined ? { temperature: config.temperature } : {}),
      ...(config.maxTokens !== undefined ? { max_completion_tokens: config.maxTokens } : {}),
    };

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
        signal,
      });
    } catch (err) {
      throw classifyNetworkError('openai', err instanceof Error ? err : new Error(String(err)));
    }

    if (!response.ok) {
      const text = await response.text().catch(() => 'unknown error');
      throw classifyHttpError('openai', response.status, text);
    }

    if (!response.body) {
      throw classifyNetworkError('openai', new Error('empty response body'));
    }

    const reader = response.body.getReader();

    // Accumulate tool calls by index (arguments arrive as partial JSON strings)
    const pendingToolCalls = new Map<
      number,
      { id: string; name: string; argumentsBuffer: string }
    >();

    let accumulatedContent = '';
    let finishReason: string | null = null;
    let usage: TokenUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };

    for await (const data of parseSseStream(reader)) {
      let chunk: OAIStreamChunk;
      try {
        chunk = JSON.parse(data) as OAIStreamChunk;
      } catch {
        continue;
      }

      if (chunk.usage) {
        usage = {
          inputTokens: chunk.usage.prompt_tokens,
          outputTokens: chunk.usage.completion_tokens,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
        };
      }

      for (const choice of chunk.choices) {
        if (choice.finish_reason) {
          finishReason = choice.finish_reason;
        }

        const { delta } = choice;

        if (delta.content) {
          accumulatedContent += delta.content;
          yield { type: 'text_delta', text: delta.content };
        }

        if (delta.tool_calls) {
          for (const tc of delta.tool_calls) {
            const existing = pendingToolCalls.get(tc.index);
            if (!existing) {
              pendingToolCalls.set(tc.index, {
                id: tc.id ?? `openai_call_${tc.index}`,
                name: tc.function?.name ?? '',
                argumentsBuffer: tc.function?.arguments ?? '',
              });
            } else {
              if (tc.id) existing.id = tc.id;
              if (tc.function?.name) existing.name += tc.function.name;
              if (tc.function?.arguments) existing.argumentsBuffer += tc.function.arguments;
            }
          }
        }
      }
    }

    const toolCalls: ToolCall[] = [];
    for (const [, pending] of [...pendingToolCalls.entries()].sort(([a], [b]) => a - b)) {
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(pending.argumentsBuffer) as Record<string, unknown>;
      } catch {
        args = { _raw: pending.argumentsBuffer };
      }
      toolCalls.push({ id: pending.id, name: pending.name, arguments: args });

      yield { type: 'tool_call', id: pending.id, name: pending.name, arguments: args };
    }

    yield { type: 'usage', usage };

    const stopReason =
      finishReason === 'tool_calls' ? 'tool_use' : finishReason === 'length' ? 'max_tokens' : 'end_turn';

    const llmResponse: LLMResponse = {
      content: accumulatedContent,
      toolCalls,
      stopReason,
      usage,
    };

    yield { type: 'done', response: llmResponse };
  }
}
