import { Module } from '@nestjs/common';
import { AnalysisController } from './analysis.controller';
import { AgentService } from './agent.service';
import { AnalysisGateway } from './analysis.gateway';

@Module({
  controllers: [AnalysisController],
  providers: [AgentService, AnalysisGateway],
})
export class AnalysisModule {}
