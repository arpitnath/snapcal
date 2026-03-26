import { nutritionLookupTool } from "./nutrition-lookup.js";
import { dailySummaryTool } from "./daily-summary.js";
import { myMealsTool } from "./my-meals.js";
import { logMealTool } from "./log-meal.js";

export { setDbAdapter, getDbAdapter } from "./db-adapter.js";
export type { DbAdapter } from "./db-adapter.js";

export interface ToolExecutor {
  name: string;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
  };
  execute(callId: string, args: Record<string, unknown>, signal: AbortSignal): Promise<unknown>;
}

export const snapcalTools: ToolExecutor[] = [
  nutritionLookupTool,
  dailySummaryTool,
  myMealsTool,
  logMealTool,
];

export { nutritionLookupTool, dailySummaryTool, myMealsTool, logMealTool };
