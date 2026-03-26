import { Module } from '@nestjs/common';
import { AnalysisController } from './analysis.controller';
import { AgentService } from './agent.service';

@Module({
  controllers: [AnalysisController],
  providers: [AgentService],
})
export class AnalysisModule {}
