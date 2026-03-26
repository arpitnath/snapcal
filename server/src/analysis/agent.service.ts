import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as path from 'node:path';

const runtimeDir = path.resolve(__dirname, '..', '..', '..', 'new_runtime', 'dist');

export type ServerMessage =
  | { type: 'text_delta'; content: string }
  | { type: 'thinking'; status: string }
  | { type: 'tool_use'; name: string; status: 'started' | 'completed' }
  | { type: 'text_done'; content: string }
  | { type: 'error'; message: string };

@Injectable()
export class AgentService implements OnModuleInit {
  private readonly logger = new Logger(AgentService.name);
  private agent: any = null;

  async onModuleInit() {
    try {
      const dbModule = await import(path.join(runtimeDir, 'db', 'connection.js'));
      const schemaModule = await import(path.join(runtimeDir, 'db', 'schema.js'));
      this.agent = await import(path.join(runtimeDir, 'agent.js'));

      const db = dbModule.getDb();
      schemaModule.initSchema(db);
      this.logger.log('SnapCal cortex runtime initialized');
    } catch (error) {
      this.logger.error(`Failed to initialize runtime: ${error}`);
    }
  }

  async analyzePhotoStreaming(
    photoBase64: string,
    emit: (event: ServerMessage) => void,
  ): Promise<void> {
    if (!this.agent) {
      emit({ type: 'error', message: 'Runtime not initialized' });
      return;
    }

    const startTime = Date.now();
    emit({ type: 'thinking', status: 'Analyzing your meal...' });

    try {
      const { response } = await this.agent.runAnalysis(photoBase64, {
        onEvent: (event: any) => {
          switch (event.type) {
            case 'text_delta':
              emit({ type: 'text_delta', content: event.text });
              break;
            case 'tool_call':
              emit({ type: 'tool_use', name: event.name, status: 'started' });
              break;
            case 'tool_result':
              emit({ type: 'tool_use', name: event.name, status: 'completed' });
              break;
            case 'synthesis_start':
              emit({ type: 'thinking', status: 'Preparing summary...' });
              break;
            case 'status':
              emit({ type: 'thinking', status: event.message });
              break;
          }
        },
      });

      const durationMs = Date.now() - startTime;
      this.logger.log(`Analysis complete in ${durationMs}ms`);
      emit({ type: 'text_done', content: response });
    } catch (error) {
      this.logger.error(`Analysis failed: ${error}`);
      emit({
        type: 'error',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async sendMessageStreaming(
    message: string,
    emit: (event: ServerMessage) => void,
  ): Promise<void> {
    if (!this.agent) {
      emit({ type: 'error', message: 'Runtime not initialized' });
      return;
    }

    emit({ type: 'thinking', status: 'Processing...' });

    try {
      const { response } = await this.agent.sendMessage(message, {
        onEvent: (event: any) => {
          switch (event.type) {
            case 'text_delta':
              emit({ type: 'text_delta', content: event.text });
              break;
            case 'tool_call':
              emit({ type: 'tool_use', name: event.name, status: 'started' });
              break;
            case 'tool_result':
              emit({ type: 'tool_use', name: event.name, status: 'completed' });
              break;
            case 'synthesis_start':
              emit({ type: 'thinking', status: 'Preparing summary...' });
              break;
          }
        },
      });

      emit({ type: 'text_done', content: response });
    } catch (error) {
      emit({
        type: 'error',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  // Keep blocking methods as REST fallback
  async analyzePhotoBlocking(photoBase64: string): Promise<{ text: string }> {
    if (!this.agent) throw new Error('Runtime not initialized');
    const { response } = await this.agent.runAnalysis(photoBase64);
    return { text: response };
  }

  async sendMessageBlocking(message: string): Promise<{ text: string }> {
    if (!this.agent) throw new Error('Runtime not initialized');
    const { response } = await this.agent.sendMessage(message);
    return { text: response };
  }
}
