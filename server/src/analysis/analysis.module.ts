import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AgentsModule } from '../agents/agents.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { AnalysisController } from './analysis.controller.js';
import { AnalysisService } from './analysis.service.js';
import { AnalysisGateway } from './analysis.gateway.js';
import { Meal } from '../entities/meal.entity.js';
import { UserMemory } from '../entities/memory.entity.js';
import { NutritionItem } from '../entities/nutrition-item.entity.js';
import { User } from '../entities/user.entity.js';
// Tools
import { NutritionLookupTool } from './tools/nutrition-lookup.tool.js';
import { NutritionSearchTool } from './tools/nutrition-search.tool.js';
import { LogMealTool } from './tools/log-meal.tool.js';
import { DailySummaryTool } from './tools/daily-summary.tool.js';
import { MyMealsTool } from './tools/my-meals.tool.js';
import { ToolRegistryService } from './tools/tool-registry.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Meal, UserMemory, NutritionItem, User]),
    AgentsModule,
    AuthModule,
  ],
  controllers: [AnalysisController],
  providers: [
    NutritionLookupTool,
    NutritionSearchTool,
    LogMealTool,
    DailySummaryTool,
    MyMealsTool,
    ToolRegistryService,
    AnalysisService,
    AnalysisGateway,
  ],
})
export class AnalysisModule {}
