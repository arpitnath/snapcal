import { Injectable, Logger } from '@nestjs/common';
import { AgentService } from '../agents/agent.service.js';
import { ToolRegistryService } from './tools/tool-registry.service.js';
import { mapAgentEvent, type ServerMessage } from './agent-event-mapper.js';
import {
  FOOD_ANALYST_SYSTEM_PROMPT,
  FOOD_ANALYST_USER_PROMPT,
} from './prompts/food-analyst.prompt.js';
import { SNAPCAL_SYSTEM_PROMPT } from './prompt.js';
import {
  validateFoodIdentification,
  type FoodIdentificationResult,
} from './types/food-analysis.types.js';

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

    const responseText = await this.agent.run({
      provider: 'gemini-vision',
      messages: [
        {
          role: 'user',
          content: FOOD_ANALYST_USER_PROMPT,
          imageBase64: photoBase64,
          imageMimeType: 'image/jpeg',
        },
      ],
      systemPrompt: FOOD_ANALYST_SYSTEM_PROMPT,
      onEvent: (event) => mapAgentEvent(event, emit),
    });

    const data = this.parseIdentificationResult(responseText);
    if (data) {
      emit({
        type: 'analysis_complete',
        data: data as unknown as Record<string, unknown>,
      });
    }

    this.logger.log(`Analysis complete in ${Date.now() - startTime}ms`);
  }

  async analyzePhotoBlocking(
    photoBase64: string,
  ): Promise<{ data: FoodIdentificationResult; timing: { total_ms: number } }> {
    const startTime = Date.now();

    const responseText = await this.agent.run({
      provider: 'gemini-vision',
      messages: [
        {
          role: 'user',
          content: FOOD_ANALYST_USER_PROMPT,
          imageBase64: photoBase64,
          imageMimeType: 'image/jpeg',
        },
      ],
      systemPrompt: FOOD_ANALYST_SYSTEM_PROMPT,
    });

    const data = this.parseIdentificationResult(responseText);
    if (!data) {
      throw new Error('Food identification returned invalid JSON');
    }

    return { data, timing: { total_ms: Date.now() - startTime } };
  }

  async sendMessageStreaming(
    message: string,
    userId: string,
    emit: (event: ServerMessage) => void,
  ): Promise<void> {
    await this.agent.run({
      messages: [{ role: 'user', content: message }],
      systemPrompt: SNAPCAL_SYSTEM_PROMPT,
      tools: this.toolRegistry.getDefinitions(),
      executeTool: this.toolRegistry.toExecutorFn(userId),
      onEvent: (event) => mapAgentEvent(event, emit),
    });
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

  private parseIdentificationResult(
    responseText: string,
  ): FoodIdentificationResult | null {
    let parsed: unknown;
    try {
      parsed = JSON.parse(responseText);
    } catch {
      this.logger.error(`Invalid JSON: ${responseText.slice(0, 500)}`);
      return null;
    }

    const validation = validateFoodIdentification(parsed);
    if (!validation.success) {
      this.logger.warn(`Schema validation failed: ${validation.error}`);
      return null;
    }

    const data = validation.data;

    this.logger.log(`--- Food Identification ---`);
    this.logger.log(`Summary: ${data.meal_summary}`);
    for (const item of data.items) {
      this.logger.log(
        `  ${item.name}: ${item.estimated_weight_g}g | qty: ${item.quantity ?? 1} | ${item.confidence} | bbox: ${item.bounding_box?.join(',') ?? 'none'}`,
      );
    }
    this.logger.log(`Scale: ${data.scale_references_used}`);
    this.logger.log(`---------------------------`);

    return data;
  }
}
