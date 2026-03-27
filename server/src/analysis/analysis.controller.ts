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
      return await this.analysisService.analyzePhotoBlocking(body.photo);
    } catch (error) {
      this.logger.error(`Analysis failed: ${error}`);
      return {
        error: 'Analysis failed',
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }

  @Post('test')
  async test(@Body() body: { photo?: string; filePath?: string }) {
    let photoBase64 = body.photo;

    if (!photoBase64 && body.filePath) {
      try {
        const fs = await import('node:fs');
        photoBase64 = fs.readFileSync(body.filePath).toString('base64');
      } catch {
        return { error: `Could not read file: ${body.filePath}` };
      }
    }

    if (!photoBase64) {
      return { error: 'Provide "photo" (base64) or "filePath"' };
    }

    try {
      this.logger.log('Running food analyst test...');
      return await this.analysisService.analyzePhotoBlocking(photoBase64);
    } catch (error) {
      this.logger.error(`Test failed: ${error}`);
      return {
        error: 'Test failed',
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
