import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import type { AnalysisProvider } from './provider.interface.js';
import type {
  AgentEvent,
  ProviderMessage,
  ToolDefinition,
  ToolExecutorFn,
} from '../types.js';

const MAX_ROUNDS = 20;

@Injectable()
export class OpenAIProvider implements AnalysisProvider {
  private readonly logger = new Logger(OpenAIProvider.name);
  private readonly client: OpenAI;
  private readonly model: string;

  constructor(configService: ConfigService) {
    this.client = new OpenAI({
      apiKey: configService.get<string>('OPENAI_API_KEY'),
    });
    this.model = configService.get<string>('SNAPCAL_MODEL') || 'gpt-5.4-mini';
  }

  async runAgentLoop(
    messages: ProviderMessage[],
    systemPrompt: string,
    tools: ToolDefinition[],
    executeTool: ToolExecutorFn,
    onEvent: (event: AgentEvent) => void,
    signal?: AbortSignal,
  ): Promise<string> {
    const oaiMessages = this.buildMessages(messages, systemPrompt);
    const oaiTools = this.buildTools(tools);

    let finalText = '';
    const startTime = Date.now();
    let firstTokenTime: number | null = null;

    for (let round = 0; round < MAX_ROUNDS; round++) {
      const roundStart = Date.now();
      const stream = await this.client.chat.completions.create({
        model: this.model,
        messages: oaiMessages,
        tools: oaiTools,
        tool_choice: 'auto',
        stream: true,
        max_completion_tokens: 4096,
      });

      let content = '';
      const pendingToolCalls = new Map<
        number,
        { id: string; name: string; args: string }
      >();
      let finishReason: string | null = null;

      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta;
        if (chunk.choices[0]?.finish_reason)
          finishReason = chunk.choices[0].finish_reason;

        if (delta?.content) {
          if (!firstTokenTime) {
            firstTokenTime = Date.now();
            this.logger.log(
              `[${this.model}] first_token: ${firstTokenTime - startTime}ms`,
            );
          }
          content += delta.content;
          onEvent({ type: 'text_delta', text: delta.content });
        }

        if (delta?.tool_calls) {
          for (const tc of delta.tool_calls) {
            const existing = pendingToolCalls.get(tc.index);
            if (!existing) {
              pendingToolCalls.set(tc.index, {
                id: tc.id ?? `call_${tc.index}`,
                name: tc.function?.name ?? '',
                args: tc.function?.arguments ?? '',
              });
            } else {
              if (tc.id) existing.id = tc.id;
              if (tc.function?.name) existing.name += tc.function.name;
              if (tc.function?.arguments)
                existing.args += tc.function.arguments;
            }
          }
        }
      }

      finalText = content || finalText;

      this.logger.log(
        `[${this.model}] round ${round + 1}: ${Date.now() - roundStart}ms | tools: ${pendingToolCalls.size}`,
      );
      if (finishReason !== 'tool_calls' || pendingToolCalls.size === 0) break;

      // Add assistant message with tool calls
      const toolCalls = [...pendingToolCalls.entries()]
        .sort(([a], [b]) => a - b)
        .map(([, tc]) => ({
          id: tc.id,
          type: 'function' as const,
          function: { name: tc.name, arguments: tc.args },
        }));

      oaiMessages.push({
        role: 'assistant',
        content: content || null,
        tool_calls: toolCalls,
      });

      // Execute tools and add results
      for (const tc of toolCalls) {
        let args: Record<string, unknown> = {};
        try {
          args = JSON.parse(tc.function.arguments) as Record<string, unknown>;
        } catch {
          args = {};
        }

        onEvent({ type: 'tool_call', name: tc.function.name, args });

        try {
          const result = await executeTool(tc.function.name, args, signal);
          onEvent({
            type: 'tool_result',
            name: tc.function.name,
            result,
            success: true,
          });
          oaiMessages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: result,
          });
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : String(err);
          onEvent({
            type: 'tool_result',
            name: tc.function.name,
            result: errMsg,
            success: false,
          });
          oaiMessages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: errMsg,
          });
        }
      }
    }

    this.logger.log(
      `[${this.model}] total: ${Date.now() - startTime}ms | first_token: ${firstTokenTime ? firstTokenTime - startTime : 'n/a'}ms`,
    );
    onEvent({ type: 'done', response: finalText });
    return finalText;
  }

  private buildMessages(
    messages: ProviderMessage[],
    systemPrompt: string,
  ): OpenAI.ChatCompletionMessageParam[] {
    const result: OpenAI.ChatCompletionMessageParam[] = [
      { role: 'system', content: systemPrompt },
    ];

    for (const msg of messages) {
      if (msg.role === 'user' && msg.imageBase64) {
        result.push({
          role: 'user',
          content: [
            {
              type: 'image_url',
              image_url: {
                url: `data:${msg.imageMimeType || 'image/jpeg'};base64,${msg.imageBase64}`,
              },
            },
            { type: 'text', text: msg.content },
          ],
        });
      } else {
        result.push({ role: msg.role, content: msg.content });
      }
    }

    return result;
  }

  private buildTools(tools: ToolDefinition[]): OpenAI.ChatCompletionTool[] {
    return tools.map((t) => ({
      type: 'function' as const,
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters as Record<string, unknown>,
      },
    }));
  }
}
