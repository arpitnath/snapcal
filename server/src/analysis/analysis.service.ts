import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { AgentService } from '../agents/agent.service.js';
import { ToolRegistryService } from './tools/tool-registry.service.js';
import { mapAgentEvent, type ServerMessage } from './agent-event-mapper.js';
import { SNAPCAL_SYSTEM_PROMPT } from './prompt.js';
import type { ProviderMessage } from '../agents/types.js';

@Injectable()
export class AnalysisService {
  private readonly logger = new Logger(AnalysisService.name);

  constructor(
    private readonly agent: AgentService,
    private readonly toolRegistry: ToolRegistryService,
  ) {}

  async analyzePhotoStreaming(
    photoBase64: string,
    userId: string,
    emit: (event: ServerMessage) => void,
  ): Promise<void> {
    const startTime = Date.now();
    emit({ type: 'thinking', status: 'Analyzing your meal...' });

    try {
      const response = await this.agent.run({
        messages: this.buildPhotoMessages(photoBase64),
        systemPrompt: SNAPCAL_SYSTEM_PROMPT,
        tools: this.toolRegistry.getDefinitions(),
        executeTool: this.toolRegistry.toExecutorFn(userId),
        onEvent: (event) => mapAgentEvent(event, emit),
      });

      this.logger.log(`Analysis complete in ${Date.now() - startTime}ms`);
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
    userId: string,
    emit: (event: ServerMessage) => void,
  ): Promise<void> {
    emit({ type: 'thinking', status: 'Processing...' });

    try {
      const response = await this.agent.run({
        messages: [{ role: 'user', content: message }],
        systemPrompt: SNAPCAL_SYSTEM_PROMPT,
        tools: this.toolRegistry.getDefinitions(),
        executeTool: this.toolRegistry.toExecutorFn(userId),
        onEvent: (event) => mapAgentEvent(event, emit),
      });

      emit({ type: 'text_done', content: response });
    } catch (error) {
      emit({
        type: 'error',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async analyzePhotoBlocking(
    photoBase64: string,
    userId: string,
  ): Promise<{ text: string }> {
    const response = await this.agent.run({
      messages: this.buildPhotoMessages(photoBase64),
      systemPrompt: SNAPCAL_SYSTEM_PROMPT,
      tools: this.toolRegistry.getDefinitions(),
      executeTool: this.toolRegistry.toExecutorFn(userId),
    });
    return { text: response };
  }

  async sendMessageBlocking(
    message: string,
    userId: string,
  ): Promise<{ text: string }> {
    const response = await this.agent.run({
      messages: [{ role: 'user', content: message }],
      systemPrompt: SNAPCAL_SYSTEM_PROMPT,
      tools: this.toolRegistry.getDefinitions(),
      executeTool: this.toolRegistry.toExecutorFn(userId),
    });
    return { text: response };
  }

  private buildPhotoMessages(photoBase64: string): ProviderMessage[] {
    const tmpDir = path.join(process.env.HOME || '/tmp', '.snapcal', 'tmp');
    if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
    const photoPath = path.join(tmpDir, `meal-${Date.now()}.jpg`);
    fs.writeFileSync(photoPath, Buffer.from(photoBase64, 'base64'));

    return [
      {
        role: 'user',
        content: `Analyze this meal photo and calculate calories for each item. Use the nutrition_lookup tool for accurate data. Photo path: ${photoPath}`,
        imageBase64: photoBase64,
        imageMimeType: 'image/jpeg',
      },
    ];
  }
}
