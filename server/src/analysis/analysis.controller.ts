import { Controller, Post, Body, Logger } from '@nestjs/common';
import { AgentService } from './agent.service';

@Controller('api/analyze')
export class AnalysisController {
  private readonly logger = new Logger(AnalysisController.name);

  constructor(private readonly agent: AgentService) {}

  @Post()
  async analyze(@Body() body: { photo?: string }) {
    if (!body.photo) {
      return { error: 'No photo provided' };
    }

    try {
      this.logger.log('Starting meal analysis...');
      const result = await this.agent.analyzePhotoBlocking(body.photo);
      return { text: result.text };
    } catch (error) {
      this.logger.error(`Analysis failed: ${error}`);
      return {
        error: 'Analysis failed',
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }

  @Post('confirm')
  async confirm(@Body() body: { message: string }) {
    if (!body.message) {
      return { error: 'message required' };
    }

    try {
      this.logger.log('Sending message to agent...');
      const result = await this.agent.sendMessageBlocking(body.message);
      return { text: result.text };
    } catch (error) {
      this.logger.error(`Confirm failed: ${error}`);
      return {
        error: 'Confirm failed',
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
