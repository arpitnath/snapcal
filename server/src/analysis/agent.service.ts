import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as path from 'node:path';

// Resolve new_runtime from project root (works in both ts-node and compiled dist/)
// In ts-node (dev): __dirname = server/src/analysis
// In compiled (prod): __dirname = server/dist/analysis
// Both need to reach new_runtime/dist/
const runtimeDir = path.resolve(__dirname, '..', '..', '..', 'new_runtime', 'dist');

export interface StreamEvent {
  type: 'text' | 'tool_call' | 'tool_result' | 'thinking' | 'done' | 'error';
  data: string;
}

@Injectable()
export class AgentService implements OnModuleInit {
  private readonly logger = new Logger(AgentService.name);
  private agent: any = null;
  private dbModule: any = null;

  async onModuleInit() {
    try {
      // Dynamic import to handle ESM/CJS boundary
      this.dbModule = await import(path.join(runtimeDir, 'db', 'connection.js'));
      const schemaModule = await import(path.join(runtimeDir, 'db', 'schema.js'));
      this.agent = await import(path.join(runtimeDir, 'agent.js'));

      const db = this.dbModule.getDb();
      schemaModule.initSchema(db);
      this.logger.log('SnapCal cortex runtime initialized');
    } catch (error) {
      this.logger.error(`Failed to initialize runtime: ${error}`);
      this.logger.error(`Runtime dir: ${runtimeDir}`);
    }
  }

  async analyzePhotoBlocking(photoBase64: string): Promise<{ text: string }> {
    if (!this.agent) throw new Error('Runtime not initialized');

    this.logger.log('Starting meal analysis...');
    const startTime = Date.now();

    const { response } = await this.agent.runAnalysis(photoBase64);
    const durationMs = Date.now() - startTime;
    this.logger.log(`Analysis complete in ${durationMs}ms`);
    return { text: response };
  }

  async sendMessageBlocking(message: string): Promise<{ text: string }> {
    if (!this.agent) throw new Error('Runtime not initialized');

    this.logger.log('Sending message to agent...');
    const { response } = await this.agent.sendMessage(message);
    return { text: response };
  }
}
