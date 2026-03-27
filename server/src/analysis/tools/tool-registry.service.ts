import { Injectable } from '@nestjs/common';
import type { ToolDefinition, ToolExecutorFn } from '../../agents/types.js';
import type { SnapCalTool } from './tool.interface.js';
import { NutritionLookupTool } from './nutrition-lookup.tool.js';
import { LogMealTool } from './log-meal.tool.js';
import { DailySummaryTool } from './daily-summary.tool.js';
import { MyMealsTool } from './my-meals.tool.js';
import { NutritionSearchTool } from './nutrition-search.tool.js';

@Injectable()
export class ToolRegistryService {
  private readonly tools: Map<string, SnapCalTool>;

  constructor(
    nutritionLookup: NutritionLookupTool,
    nutritionSearch: NutritionSearchTool,
    logMeal: LogMealTool,
    dailySummary: DailySummaryTool,
    myMeals: MyMealsTool,
  ) {
    this.tools = new Map<string, SnapCalTool>([
      [nutritionLookup.name, nutritionLookup],
      [nutritionSearch.name, nutritionSearch],
      [logMeal.name, logMeal],
      [dailySummary.name, dailySummary],
      [myMeals.name, myMeals],
    ]);
  }

  /** Get only the nutrition_search tool for enrichment step */
  getSearchToolDefinitions(): ToolDefinition[] {
    const searchTool = this.tools.get('nutrition_search');
    return searchTool
      ? [
          {
            name: searchTool.name,
            description: searchTool.description,
            parameters: searchTool.parameters,
          },
        ]
      : [];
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
