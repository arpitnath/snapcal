import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  GoogleGenerativeAI,
  type GenerativeModel,
  type GenerationConfig,
  type Part,
} from '@google/generative-ai';
import type { AnalysisProvider } from './provider.interface.js';
import type {
  AgentEvent,
  ProviderMessage,
  ToolDefinition,
  ToolExecutorFn,
} from '../types.js';

const MODEL_NAME = 'gemini-3-flash-preview';

/**
 * Extended generation config that includes thinkingConfig,
 * which is supported by the API but not yet in the SDK types.
 */
interface GeminiGenerationConfig extends GenerationConfig {
  thinkingConfig?: { thinkingLevel: string };
}

@Injectable()
export class GeminiVisionProvider implements AnalysisProvider {
  private readonly logger = new Logger(GeminiVisionProvider.name);
  private readonly model: GenerativeModel;

  constructor(configService: ConfigService) {
    const apiKey = configService.get<string>('GEMINI_API_KEY') ?? '';
    const genAI = new GoogleGenerativeAI(apiKey);

    const generationConfig: GeminiGenerationConfig = {
      thinkingConfig: { thinkingLevel: 'minimal' },
      responseMimeType: 'application/json',
    };

    this.model = genAI.getGenerativeModel({
      model: MODEL_NAME,
      generationConfig: generationConfig as GenerationConfig,
    });
  }

  async runAgentLoop(
    messages: ProviderMessage[],
    systemPrompt: string,
    _tools: ToolDefinition[],
    _executeTool: ToolExecutorFn,
    onEvent: (event: AgentEvent) => void,
    signal?: AbortSignal,
  ): Promise<string> {
    const parts = this.buildParts(messages);
    const startTime = Date.now();

    const configuredModel = this.model;

    const result = await configuredModel.generateContent(
      {
        contents: [{ role: 'user', parts }],
        systemInstruction: { role: 'system', parts: [{ text: systemPrompt }] },
      },
      signal ? { signal } : undefined,
    );

    const firstTokenTime = Date.now();
    this.logger.log(
      `[${MODEL_NAME}] first_token: ${firstTokenTime - startTime}ms`,
    );

    const responseText = result.response.text();

    onEvent({ type: 'text_delta', text: responseText });

    this.logger.log(
      `[${MODEL_NAME}] total: ${Date.now() - startTime}ms | first_token: ${firstTokenTime - startTime}ms`,
    );

    onEvent({ type: 'done', response: responseText });
    return responseText;
  }

  private buildParts(messages: ProviderMessage[]): Part[] {
    const parts: Part[] = [];

    for (const msg of messages) {
      if (msg.role !== 'user') continue;

      if (msg.imageBase64) {
        parts.push({
          inlineData: {
            mimeType: msg.imageMimeType ?? 'image/jpeg',
            data: msg.imageBase64,
          },
        });
      }

      parts.push({ text: msg.content });
    }

    return parts;
  }
}
