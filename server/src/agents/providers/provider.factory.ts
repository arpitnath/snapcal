import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AnalysisProvider } from './provider.interface.js';
import { AnthropicProvider } from './anthropic.provider.js';
import { OpenAIProvider } from './openai.provider.js';
import { OpenAIRealtimeProvider } from './openai-realtime.provider.js';
import { GeminiVisionProvider } from './gemini-vision.provider.js';

@Injectable()
export class ProviderFactory {
  constructor(
    private readonly configService: ConfigService,
    private readonly anthropic: AnthropicProvider,
    private readonly openai: OpenAIProvider,
    private readonly openaiRealtime: OpenAIRealtimeProvider,
    private readonly geminiVision: GeminiVisionProvider,
  ) {}

  getProvider(): AnalysisProvider {
    const provider =
      this.configService.get<string>('SNAPCAL_PROVIDER') || 'anthropic';

    switch (provider) {
      case 'anthropic':
        return this.anthropic;
      case 'openai':
        return this.openai;
      case 'openai-realtime':
        return this.openaiRealtime;
      case 'gemini-vision':
        return this.geminiVision;
      default:
        return this.anthropic;
    }
  }
}
