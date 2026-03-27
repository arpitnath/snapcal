import { Controller, Post, Body, Logger, UseGuards } from '@nestjs/common';
import { AnalysisService } from './analysis.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../decorators/user.decorator.js';
import { User } from '../entities/user.entity.js';

@Controller('api/analyze')
export class AnalysisController {
  private readonly logger = new Logger(AnalysisController.name);

  constructor(private readonly analysisService: AnalysisService) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  async analyze(@CurrentUser() user: User, @Body() body: { photo?: string }) {
    if (!body.photo) {
      return { error: 'No photo provided' };
    }

    try {
      this.logger.log(`Starting meal analysis for user ${user.id}`);
      const result = await this.analysisService.analyzePhotoBlocking(
        body.photo,
      );
      return result;
    } catch (error) {
      this.logger.error(`Analysis failed: ${error}`);
      return {
        error: 'Analysis failed',
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }

  @UseGuards(JwtAuthGuard)
  @Post('confirm')
  async confirm(@CurrentUser() user: User, @Body() body: { message: string }) {
    if (!body.message) {
      return { error: 'message required' };
    }

    try {
      const result = await this.analysisService.sendMessageBlocking(
        body.message,
        user.id,
      );
      return { text: result.text };
    } catch (error) {
      this.logger.error(`Confirm failed: ${error}`);
      return {
        error: 'Confirm failed',
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /** Internal test endpoint — no auth required, for dev verification */
  @Post('test')
  async test(@Body() body: { photo?: string }) {
    if (!body.photo) {
      return { error: 'No photo provided' };
    }

    try {
      this.logger.log('Running food analyst test...');
      const result = await this.analysisService.analyzePhotoBlocking(
        body.photo,
      );
      return result;
    } catch (error) {
      this.logger.error(`Test failed: ${error}`);
      return {
        error: 'Test failed',
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
