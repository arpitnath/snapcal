import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Anthropic from '@anthropic-ai/sdk';
import type { AnalysisProvider } from './provider.interface.js';
import type {
  AgentEvent,
  ProviderMessage,
  ToolDefinition,
  ToolExecutorFn,
} from '../types.js';

const MAX_ROUNDS = 20;

@Injectable()
export class AnthropicProvider implements AnalysisProvider {
  private readonly logger = new Logger(AnthropicProvider.name);
  private readonly client: Anthropic;
  private readonly model: string;

  constructor(configService: ConfigService) {
    this.client = new Anthropic({
      apiKey: configService.get<string>('ANTHROPIC_API_KEY'),
    });
    this.model =
      configService.get<string>('ANTHROPIC_MODEL') || 'claude-sonnet-4-6';
  }

  async runAgentLoop(
    messages: ProviderMessage[],
    systemPrompt: string,
    tools: ToolDefinition[],
    executeTool: ToolExecutorFn,
    onEvent: (event: AgentEvent) => void,
    signal?: AbortSignal,
  ): Promise<string> {
    const anthropicMessages = this.buildMessages(messages);
    const anthropicTools = this.buildTools(tools);

    let finalText = '';
    const startTime = Date.now();
    let firstTokenTime: number | null = null;

    for (let round = 0; round < MAX_ROUNDS; round++) {
      const roundStart = Date.now();
      const stream = this.client.messages.stream({
        model: this.model,
        max_tokens: 4096,
        system: systemPrompt,
        messages: anthropicMessages,
        tools: anthropicTools,
      });

      stream.on('text', (text) => {
        if (!firstTokenTime) {
          firstTokenTime = Date.now();
          this.logger.log(
            `[${this.model}] first_token: ${firstTokenTime - startTime}ms`,
          );
        }
        onEvent({ type: 'text_delta', text });
      });

      const response = await stream.finalMessage();
      finalText = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === 'text')
        .map((b) => b.text)
        .join('');

      // Add assistant response to conversation
      anthropicMessages.push({ role: 'assistant', content: response.content });

      const toolBlocks = response.content.filter(
        (b): b is Anthropic.ToolUseBlock => b.type === 'tool_use',
      );

      this.logger.log(
        `[${this.model}] round ${round + 1}: ${Date.now() - roundStart}ms | tools: ${toolBlocks.length}`,
      );
      if (response.stop_reason !== 'tool_use') break;

      const toolResults: Anthropic.ToolResultBlockParam[] = [];

      for (const block of toolBlocks) {
        onEvent({
          type: 'tool_call',
          name: block.name,
          args: block.input as Record<string, unknown>,
        });

        try {
          const result = await executeTool(
            block.name,
            block.input as Record<string, unknown>,
            signal,
          );
          onEvent({
            type: 'tool_result',
            name: block.name,
            result,
            success: true,
          });
          toolResults.push({
            type: 'tool_result',
            tool_use_id: block.id,
            content: result,
          });
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : String(err);
          onEvent({
            type: 'tool_result',
            name: block.name,
            result: errMsg,
            success: false,
          });
          toolResults.push({
            type: 'tool_result',
            tool_use_id: block.id,
            content: errMsg,
            is_error: true,
          });
        }
      }

      anthropicMessages.push({ role: 'user', content: toolResults });
    }

    this.logger.log(
      `[${this.model}] total: ${Date.now() - startTime}ms | first_token: ${firstTokenTime ? firstTokenTime - startTime : 'n/a'}ms`,
    );
    onEvent({ type: 'done', response: finalText });
    return finalText;
  }

  private buildMessages(messages: ProviderMessage[]): Anthropic.MessageParam[] {
    return messages.map((msg) => {
      if (msg.role === 'user' && msg.imageBase64) {
        return {
          role: 'user' as const,
          content: [
            {
              type: 'image' as const,
              source: {
                type: 'base64' as const,
                media_type: (msg.imageMimeType || 'image/jpeg') as 'image/jpeg',
                data: msg.imageBase64,
              },
            },
            { type: 'text' as const, text: msg.content },
          ],
        };
      }
      return { role: msg.role, content: msg.content };
    });
  }

  private buildTools(tools: ToolDefinition[]): Anthropic.Tool[] {
    return tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.parameters as Anthropic.Tool['input_schema'],
    }));
  }
}
