import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import WebSocket from 'ws';
import type { AnalysisProvider } from './provider.interface.js';
import type {
  AgentEvent,
  ProviderMessage,
  ToolDefinition,
  ToolExecutorFn,
} from '../types.js';

const REALTIME_URL = 'wss://api.openai.com/v1/realtime';

@Injectable()
export class OpenAIRealtimeProvider implements AnalysisProvider {
  private readonly apiKey: string;
  private readonly model: string;

  constructor(configService: ConfigService) {
    this.apiKey = configService.get<string>('OPENAI_API_KEY') || '';
    this.model = configService.get<string>('SNAPCAL_MODEL') || 'gpt-realtime-mini';
  }

  runAgentLoop(
    messages: ProviderMessage[],
    systemPrompt: string,
    tools: ToolDefinition[],
    executeTool: ToolExecutorFn,
    onEvent: (event: AgentEvent) => void,
    signal?: AbortSignal,
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      const url = `${REALTIME_URL}?model=${this.model}`;
      const ws = new WebSocket(url, {
        headers: { Authorization: `Bearer ${this.apiKey}` },
      });

      let accumulatedText = '';
      const pendingCalls = new Map<string, { name: string; args: string }>();

      const cleanup = () => {
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
      };

      if (signal) {
        signal.addEventListener('abort', () => {
          cleanup();
          reject(new Error('Aborted'));
        }, { once: true });
      }

      ws.on('open', () => {
        // Configure session
        ws.send(JSON.stringify({
          type: 'session.update',
          session: {
            type: 'realtime',
            instructions: systemPrompt,
            tools: tools.map((t) => ({
              type: 'function',
              name: t.name,
              description: t.description,
              parameters: t.parameters,
            })),
          },
        }));

        // Send user messages
        for (const msg of messages) {
          if (msg.role !== 'user') continue;
          const content: Array<Record<string, unknown>> = [];

          if (msg.imageBase64) {
            content.push({
              type: 'input_image',
              image_url: `data:${msg.imageMimeType || 'image/jpeg'};base64,${msg.imageBase64}`,
            });
          }
          content.push({ type: 'input_text', text: msg.content });

          ws.send(JSON.stringify({
            type: 'conversation.item.create',
            item: { type: 'message', role: 'user', content },
          }));
        }

        ws.send(JSON.stringify({ type: 'response.create' }));
      });

      ws.on('message', async (data: WebSocket.Data) => {
        let event: Record<string, unknown>;
        try {
          event = JSON.parse(data.toString());
        } catch {
          return;
        }

        const eventType = event.type as string;

        switch (eventType) {
          case 'response.output_text.delta':
            accumulatedText += event.delta as string;
            onEvent({ type: 'text_delta', text: event.delta as string });
            break;

          case 'response.function_call_arguments.delta': {
            const callId = event.call_id as string;
            const existing = pendingCalls.get(callId) || { name: '', args: '' };
            existing.args += event.delta as string;
            pendingCalls.set(callId, existing);
            break;
          }

          case 'response.output_item.added': {
            const item = event.item as Record<string, unknown>;
            if (item?.type === 'function_call') {
              pendingCalls.set(item.call_id as string, {
                name: item.name as string,
                args: '',
              });
            }
            break;
          }

          case 'response.output_item.done': {
            const item = event.item as Record<string, unknown>;
            if (item?.type === 'function_call' && item.call_id) {
              const callId = item.call_id as string;
              const fc = pendingCalls.get(callId);
              const toolName = fc?.name || (item.name as string);
              let args: Record<string, unknown> = {};
              try {
                args = JSON.parse(fc?.args || (item.arguments as string) || '{}');
              } catch { /* empty */ }

              onEvent({ type: 'tool_call', name: toolName, args });

              try {
                const result = await executeTool(toolName, args);
                onEvent({ type: 'tool_result', name: toolName, result, success: true });

                ws.send(JSON.stringify({
                  type: 'conversation.item.create',
                  item: {
                    type: 'function_call_output',
                    call_id: callId,
                    output: result,
                  },
                }));
                ws.send(JSON.stringify({ type: 'response.create' }));
              } catch (err) {
                const errMsg = err instanceof Error ? err.message : String(err);
                onEvent({ type: 'tool_result', name: toolName, result: errMsg, success: false });

                ws.send(JSON.stringify({
                  type: 'conversation.item.create',
                  item: {
                    type: 'function_call_output',
                    call_id: callId,
                    output: JSON.stringify({ error: errMsg }),
                  },
                }));
                ws.send(JSON.stringify({ type: 'response.create' }));
              }

              pendingCalls.delete(callId);
            }
            break;
          }

          case 'response.done': {
            const response = event.response as Record<string, unknown>;
            const output = response?.output as Array<Record<string, unknown>> | undefined;
            const hasToolCalls = output?.some((o) => o.type === 'function_call');

            if (!hasToolCalls) {
              onEvent({ type: 'done', response: accumulatedText });
              cleanup();
              resolve(accumulatedText);
            }
            break;
          }

          case 'error': {
            const err = event.error as Record<string, unknown>;
            cleanup();
            reject(new Error((err?.message as string) || 'Realtime API error'));
            break;
          }
        }
      });

      ws.on('error', (err: Error) => {
        reject(err);
      });

      ws.on('close', () => {
        if (accumulatedText) {
          resolve(accumulatedText);
        }
      });
    });
  }
}
