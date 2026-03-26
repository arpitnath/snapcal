import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { runAnalysis, sendMessage } from '../../../new_runtime/agent.js';
import { getDb } from '../../../new_runtime/db/connection.js';
import { initSchema } from '../../../new_runtime/db/schema.js';
import type { AgentEvent, Message } from '../../../new_runtime/cortex/types.js';

export interface StreamEvent {
  type: 'text' | 'tool_call' | 'tool_result' | 'thinking' | 'done' | 'error';
  data: string;
}

@Injectable()
export class AgentService implements OnModuleInit {
  private readonly logger = new Logger(AgentService.name);

  onModuleInit() {
    // Initialize the database on server start
    const db = getDb();
    initSchema(db);
    this.logger.log('SnapCal runtime initialized');
  }

  async *analyzePhoto(photoBase64: string): AsyncGenerator<StreamEvent> {
    this.logger.log('Starting meal analysis (streaming)...');
    const startTime = Date.now();

    try {
      const { response, events } = await runAnalysis(photoBase64, {
        onEvent: (event: AgentEvent) => {
          this.logger.debug(`Agent event: ${event.type}`);
        },
      });

      // Yield accumulated events as stream events
      for (const event of events) {
        switch (event.type) {
          case 'text_delta':
            yield { type: 'text', data: event.text };
            break;
          case 'tool_call':
            yield { type: 'tool_call', data: JSON.stringify({ name: event.name, round: event.round }) };
            break;
          case 'tool_result':
            yield { type: 'tool_result', data: JSON.stringify({ name: event.name, success: event.success }) };
            break;
          case 'synthesis_start':
            yield { type: 'thinking', data: 'Synthesizing response...' };
            break;
          case 'done':
            yield { type: 'done', data: event.response };
            break;
        }
      }

      const durationMs = Date.now() - startTime;
      this.logger.log(`Analysis complete in ${durationMs}ms`);
    } catch (error) {
      this.logger.error(`Analysis failed: ${error}`);
      yield { type: 'error', data: error instanceof Error ? error.message : String(error) };
    }
  }

  async analyzePhotoBlocking(photoBase64: string): Promise<{ text: string }> {
    this.logger.log('Starting meal analysis (blocking)...');
    const startTime = Date.now();

    try {
      const { response } = await runAnalysis(photoBase64);
      const durationMs = Date.now() - startTime;
      this.logger.log(`Analysis complete in ${durationMs}ms`);
      return { text: response };
    } catch (error) {
      this.logger.error(`Analysis failed: ${error}`);
      throw error;
    }
  }

  async sendMessageBlocking(
    message: string,
    history?: Message[],
  ): Promise<{ text: string }> {
    this.logger.log('Sending message to agent...');

    try {
      const { response } = await sendMessage(message, { history });
      return { text: response };
    } catch (error) {
      this.logger.error(`Message failed: ${error}`);
      throw error;
    }
  }
}
