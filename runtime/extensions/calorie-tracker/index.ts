import { definePluginEntry, type AnyAgentTool } from "openclaw/plugin-sdk/plugin-entry";
import { getDb } from "./src/db/connection.js";
import { initSchema } from "./src/db/schema.js";
import { createDailySummaryTool } from "./src/tools/daily-summary.js";
import { createLogMealTool } from "./src/tools/log-meal.js";
import { createMyMealsTool } from "./src/tools/my-meals.js";
import { createNutritionLookupTool } from "./src/tools/nutrition-lookup.js";

export default definePluginEntry({
  id: "calorie-tracker",
  name: "SnapCal Calorie Tracker",
  description: "Indian food calorie tracking with vision analysis and nutrition lookup",
  register(api) {
    const dbPath = (api.pluginConfig as Record<string, unknown>)?.dbPath as string | undefined;
    const db = getDb(dbPath);
    initSchema(db);

    api.registerTool(createNutritionLookupTool(api) as AnyAgentTool);
    api.registerTool(createDailySummaryTool(api) as AnyAgentTool);
    api.registerTool(createMyMealsTool(api) as AnyAgentTool);
    api.registerTool(createLogMealTool(api) as AnyAgentTool);

    api.logger.info("calorie-tracker: 4 tools registered");
  },
});
