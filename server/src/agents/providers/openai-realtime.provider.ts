import { Injectable, Logger } from '@nestjs/common';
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

interface RealtimeSession {
  accumulatedText: string;
  pendingCalls: Map<string, { name: string; args: string }>;
}

/** Safely convert unknown WebSocket event value to string */
function str(value: unknown): string {
  return typeof value === 'string' ? value : (JSON.stringify(value) ?? '');
}

function parseWsData(data: WebSocket.Data): string {
  if (typeof data === 'string') return data;
  if (Buffer.isBuffer(data)) return data.toString('utf-8');
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf-8');
  return Buffer.from(data).toString('utf-8');
}

@Injectable()
export class OpenAIRealtimeProvider implements AnalysisProvider {
  private readonly logger = new Logger(OpenAIRealtimeProvider.name);
  private readonly apiKey: string;
  private readonly model: string;

  constructor(configService: ConfigService) {
    this.apiKey = configService.get<string>('OPENAI_API_KEY') ?? '';
    this.model =
      configService.get<string>('SNAPCAL_MODEL') ?? 'gpt-realtime-mini';
  }

  runAgentLoop(
    messages: ProviderMessage[],
    systemPrompt: string,
    tools: ToolDefinition[],
    executeTool: ToolExecutorFn,
    onEvent: (event: AgentEvent) => void,
    signal?: AbortSignal,
  ): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const ws = new WebSocket(`${REALTIME_URL}?model=${this.model}`, {
        headers: { Authorization: `Bearer ${this.apiKey}` },
      });

      const session: RealtimeSession = {
        accumulatedText: '',
        pendingCalls: new Map(),
      };

      const cleanup = (): void => {
        if (
          ws.readyState === WebSocket.OPEN ||
          ws.readyState === WebSocket.CONNECTING
        ) {
          ws.close();
        }
      };

      if (signal) {
        signal.addEventListener(
          'abort',
          () => {
            cleanup();
            reject(new Error('Aborted'));
          },
          { once: true },
        );
      }

      ws.on('open', () => {
        this.sendSessionConfig(ws, systemPrompt, tools);
        this.sendUserMessages(ws, messages);
        ws.send(JSON.stringify({ type: 'response.create' }));
      });

      ws.on('message', (data: WebSocket.Data) => {
        const raw = parseWsData(data);
        let event: Record<string, unknown>;
        try {
          event = JSON.parse(raw) as Record<string, unknown>;
        } catch {
          return;
        }

        this.handleRealtimeEvent(
          event,
          session,
          ws,
          onEvent,
          executeTool,
          cleanup,
          resolve,
          reject,
        );
      });

      ws.on('error', (err: Error) => {
        reject(err);
      });
      ws.on('close', () => {
        if (session.accumulatedText) resolve(session.accumulatedText);
      });
    });
  }

  private sendSessionConfig(
    ws: WebSocket,
    systemPrompt: string,
    tools: ToolDefinition[],
  ): void {
    ws.send(
      JSON.stringify({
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
      }),
    );
  }

  private sendUserMessages(ws: WebSocket, messages: ProviderMessage[]): void {
    for (const msg of messages) {
      if (msg.role !== 'user') continue;
      const content: Array<Record<string, unknown>> = [];

      if (msg.imageBase64) {
        content.push({
          type: 'input_image',
          image_url: `data:${msg.imageMimeType ?? 'image/jpeg'};base64,${msg.imageBase64}`,
        });
      }
      content.push({ type: 'input_text', text: msg.content });

      ws.send(
        JSON.stringify({
          type: 'conversation.item.create',
          item: { type: 'message', role: 'user', content },
        }),
      );
    }
  }

  private handleRealtimeEvent(
    event: Record<string, unknown>,
    session: RealtimeSession,
    ws: WebSocket,
    onEvent: (event: AgentEvent) => void,
    executeTool: ToolExecutorFn,
    cleanup: () => void,
    resolve: (value: string) => void,
    reject: (reason: Error) => void,
  ): void {
    const eventType = str(event.type);

    switch (eventType) {
      case 'response.output_text.delta': {
        const delta = str(event.delta);
        session.accumulatedText += delta;
        onEvent({ type: 'text_delta', text: delta });
        break;
      }

      case 'response.function_call_arguments.delta': {
        const callId = str(event.call_id);
        const existing = session.pendingCalls.get(callId) ?? {
          name: '',
          args: '',
        };
        existing.args += str(event.delta);
        session.pendingCalls.set(callId, existing);
        break;
      }

      case 'response.output_item.added': {
        const item = event.item as Record<string, unknown> | undefined;
        if (item?.type === 'function_call') {
          session.pendingCalls.set(str(item.call_id), {
            name: str(item.name),
            args: '',
          });
        }
        break;
      }

      case 'response.output_item.done': {
        const item = event.item as Record<string, unknown> | undefined;
        if (item?.type === 'function_call' && item.call_id) {
          void this.executeToolCall(item, session, ws, onEvent, executeTool);
        }
        break;
      }

      case 'response.done': {
        const response = event.response as Record<string, unknown> | undefined;
        const output = response?.output as
          | Array<Record<string, unknown>>
          | undefined;
        const hasToolCalls = output?.some((o) => o.type === 'function_call');

        if (!hasToolCalls) {
          onEvent({ type: 'done', response: session.accumulatedText });
          cleanup();
          resolve(session.accumulatedText);
        }
        break;
      }

      case 'error': {
        const err = event.error as Record<string, unknown> | undefined;
        cleanup();
        reject(new Error(str(err?.message) || 'Realtime API error'));
        break;
      }
    }
  }

  private async executeToolCall(
    item: Record<string, unknown>,
    session: RealtimeSession,
    ws: WebSocket,
    onEvent: (event: AgentEvent) => void,
    executeTool: ToolExecutorFn,
  ): Promise<void> {
    const callId = str(item.call_id);
    const fc = session.pendingCalls.get(callId);
    const toolName = fc?.name || str(item.name);

    let args: Record<string, unknown> = {};
    try {
      const rawArgs = fc?.args || str(item.arguments) || '{}';
      args = JSON.parse(rawArgs) as Record<string, unknown>;
    } catch {
      /* empty */
    }

    onEvent({ type: 'tool_call', name: toolName, args });

    try {
      const result = await executeTool(toolName, args);
      onEvent({ type: 'tool_result', name: toolName, result, success: true });

      ws.send(
        JSON.stringify({
          type: 'conversation.item.create',
          item: {
            type: 'function_call_output',
            call_id: callId,
            output: result,
          },
        }),
      );
      ws.send(JSON.stringify({ type: 'response.create' }));
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      onEvent({
        type: 'tool_result',
        name: toolName,
        result: errMsg,
        success: false,
      });

      ws.send(
        JSON.stringify({
          type: 'conversation.item.create',
          item: {
            type: 'function_call_output',
            call_id: callId,
            output: JSON.stringify({ error: errMsg }),
          },
        }),
      );
      ws.send(JSON.stringify({ type: 'response.create' }));
    }

    session.pendingCalls.delete(callId);
  }
}
