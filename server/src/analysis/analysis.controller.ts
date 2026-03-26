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
      const result = await this.agent.analyzePhoto(body.photo);

      return {
        text: result.text,
        sessionId: result.sessionId,
      };
    } catch (error) {
      this.logger.error(`Analysis failed: ${error}`);
      return {
        error: 'Analysis failed',
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }

  @Post('confirm')
  async confirm(
    @Body()
    body: {
      message: string;
      sessionId: string;
    },
  ) {
    if (!body.message || !body.sessionId) {
      return { error: 'message and sessionId required' };
    }

    try {
      this.logger.log('Sending HITL answers to agent...');
      const result = await this.agent.sendMessage(
        body.message,
        body.sessionId,
      );

      return {
        text: result.text,
        sessionId: result.sessionId,
      };
    } catch (error) {
      this.logger.error(`Confirm failed: ${error}`);
      return {
        error: 'Confirm failed',
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
