import { Injectable } from '@nestjs/common';
import type { ToolDefinition, ToolExecutorFn } from '../../agents/types.js';
import type { SnapCalTool } from './tool.interface.js';
import { NutritionLookupTool } from './nutrition-lookup.tool.js';
import { LogMealTool } from './log-meal.tool.js';
import { DailySummaryTool } from './daily-summary.tool.js';
import { MyMealsTool } from './my-meals.tool.js';

@Injectable()
export class ToolRegistryService {
  private readonly tools: Map<string, SnapCalTool>;

  constructor(
    nutritionLookup: NutritionLookupTool,
    logMeal: LogMealTool,
    dailySummary: DailySummaryTool,
    myMeals: MyMealsTool,
  ) {
    this.tools = new Map<string, SnapCalTool>([
      [nutritionLookup.name, nutritionLookup],
      [logMeal.name, logMeal],
      [dailySummary.name, dailySummary],
      [myMeals.name, myMeals],
    ]);
  }

  getDefinitions(): ToolDefinition[] {
    return [...this.tools.values()].map((t) => ({
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    }));
  }

  toExecutorFn(userId: string): ToolExecutorFn {
    return async (name, args, signal) => {
      const tool = this.tools.get(name);
      if (!tool) return JSON.stringify({ error: `Unknown tool: ${name}` });

      const timeout = AbortSignal.timeout(30_000);
      const effectiveSignal = signal
        ? AbortSignal.any([signal, timeout])
        : timeout;

      return tool.execute(userId, args, effectiveSignal);
    };
  }
}
