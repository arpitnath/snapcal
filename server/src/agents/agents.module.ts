import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AgentService } from './agent.service.js';
import { AnthropicProvider } from './providers/anthropic.provider.js';
import { OpenAIProvider } from './providers/openai.provider.js';
import { OpenAIRealtimeProvider } from './providers/openai-realtime.provider.js';
import { GeminiVisionProvider } from './providers/gemini-vision.provider.js';
import { ProviderFactory } from './providers/provider.factory.js';

@Module({
  imports: [ConfigModule],
  providers: [
    AnthropicProvider,
    OpenAIProvider,
    OpenAIRealtimeProvider,
    GeminiVisionProvider,
    ProviderFactory,
    AgentService,
  ],
  exports: [AgentService],
})
export class AgentsModule {}
