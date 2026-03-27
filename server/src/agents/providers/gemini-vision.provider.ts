import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI, type FunctionDeclaration } from '@google/genai';
import type { AnalysisProvider } from './provider.interface.js';
import type {
  AgentEvent,
  ProviderMessage,
  ToolDefinition,
  ToolExecutorFn,
} from '../types.js';

const MODEL_NAME = 'gemini-2.5-flash';
const MAX_TOOL_ROUNDS = 5;

@Injectable()
export class GeminiVisionProvider implements AnalysisProvider {
  private readonly logger = new Logger(GeminiVisionProvider.name);
  private readonly ai: GoogleGenAI;

  constructor(configService: ConfigService) {
    const apiKey = configService.get<string>('GEMINI_API_KEY') ?? '';
    this.ai = new GoogleGenAI({ apiKey });
  }

  async runAgentLoop(
    messages: ProviderMessage[],
    systemPrompt: string,
    tools: ToolDefinition[],
    executeTool: ToolExecutorFn,
    onEvent: (event: AgentEvent) => void,
    signal?: AbortSignal,
  ): Promise<string> {
    void signal; // TODO: pass to generateContentStream when SDK supports it
    const startTime = Date.now();
    let firstTokenTime: number | null = null;

    const contents = this.buildContents(messages);
    const config = this.buildConfig(systemPrompt, tools);

    let finalText = '';

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const roundStart = Date.now();
      let roundText = '';

      const response = await this.ai.models.generateContentStream({
        model: MODEL_NAME,
        config,
        contents,
      });

      // Collect function calls from streaming response
      const functionCalls: Array<{
        name: string;
        args: Record<string, unknown>;
      }> = [];

      for await (const chunk of response) {
        // Track first token
        if (!firstTokenTime && chunk.text) {
          firstTokenTime = Date.now();
          this.logger.log(
            `[${MODEL_NAME}] first_token: ${firstTokenTime - startTime}ms`,
          );
        }

        // Accumulate text
        if (chunk.text) {
          roundText += chunk.text;
          onEvent({ type: 'text_delta', text: chunk.text });
        }

        // Collect function calls from candidates
        const parts = chunk.candidates?.[0]?.content?.parts;
        if (parts) {
          for (const part of parts) {
            if (part.functionCall) {
              functionCalls.push({
                name: part.functionCall.name ?? '',
                args: part.functionCall.args ?? {},
              });
            }
          }
        }
      }

      // If there are function calls, execute them and continue
      if (functionCalls.length > 0) {
        // Add model response to conversation
        contents.push({
          role: 'model',
          parts: functionCalls.map((fc) => ({
            functionCall: { name: fc.name, args: fc.args },
          })),
        });

        // Execute tools
        const functionResponses: Array<{
          functionResponse: { name: string; response: object };
        }> = [];

        for (const fc of functionCalls) {
          onEvent({ type: 'tool_call', name: fc.name, args: fc.args });

          try {
            const result = await executeTool(fc.name, fc.args);
            onEvent({
              type: 'tool_result',
              name: fc.name,
              result,
              success: true,
            });
            functionResponses.push({
              functionResponse: {
                name: fc.name,
                response: JSON.parse(result) as object,
              },
            });
          } catch (err) {
            const errMsg = err instanceof Error ? err.message : String(err);
            onEvent({
              type: 'tool_result',
              name: fc.name,
              result: errMsg,
              success: false,
            });
            functionResponses.push({
              functionResponse: {
                name: fc.name,
                response: { error: errMsg },
              },
            });
          }
        }

        // Add function responses to conversation
        contents.push({ role: 'user', parts: functionResponses });

        this.logger.log(
          `[${MODEL_NAME}] round ${round + 1}: ${Date.now() - roundStart}ms | tools: ${functionCalls.length}`,
        );
        continue;
      }

      // No function calls — final text response
      finalText = roundText;
      this.logger.log(
        `[${MODEL_NAME}] round ${round + 1}: ${Date.now() - roundStart}ms | tools: 0`,
      );
      break;
    }

    this.logger.log(
      `[${MODEL_NAME}] total: ${Date.now() - startTime}ms | first_token: ${firstTokenTime ? firstTokenTime - startTime : 'n/a'}ms`,
    );

    onEvent({ type: 'done', response: finalText });
    return finalText;
  }

  private buildContents(
    messages: ProviderMessage[],
  ): Array<{ role: string; parts: Array<Record<string, unknown>> }> {
    const contents: Array<{
      role: string;
      parts: Array<Record<string, unknown>>;
    }> = [];

    for (const msg of messages) {
      if (msg.role !== 'user') continue;
      const parts: Array<Record<string, unknown>> = [];

      if (msg.imageBase64) {
        parts.push({
          inlineData: {
            mimeType: msg.imageMimeType ?? 'image/jpeg',
            data: msg.imageBase64,
          },
        });
      }

      parts.push({ text: msg.content });
      contents.push({ role: 'user', parts });
    }

    return contents;
  }

  private buildConfig(
    systemPrompt: string,
    tools: ToolDefinition[],
  ): Record<string, unknown> {
    const thinkingConfig = MODEL_NAME.includes('3-flash')
      ? { thinkingLevel: 'MINIMAL' }
      : { thinkingBudget: 0 };

    const config: Record<string, unknown> = {
      temperature: 1,
      topP: 0.95,
      thinkingConfig,
      responseMimeType: 'application/json',
      systemInstruction: [{ text: systemPrompt }],
    };

    if (tools.length > 0) {
      config.tools = [
        {
          functionDeclarations: tools.map(
            (t): FunctionDeclaration => ({
              name: t.name,
              description: t.description,
              parameters:
                t.parameters as unknown as FunctionDeclaration['parameters'],
            }),
          ),
        },
      ];
    }

    return config;
  }
}
