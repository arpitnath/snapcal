import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalysisController } from './analysis.controller.js';
import { AgentService } from './agent.service.js';
import { AnalysisGateway } from './analysis.gateway.js';
import { AuthModule } from '../auth/auth.module.js';
import { Meal } from '../entities/meal.entity.js';
import { UserMemory } from '../entities/memory.entity.js';
import { NutritionItem } from '../entities/nutrition-item.entity.js';
import { User } from '../entities/user.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Meal, UserMemory, NutritionItem, User]),
    AuthModule,
  ],
  controllers: [AnalysisController],
  providers: [AgentService, AnalysisGateway],
})
export class AnalysisModule {}
