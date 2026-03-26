import { Type } from "@sinclair/typebox";
import { jsonResult, readNumberParam, readStringParam } from "openclaw/plugin-sdk/agent-runtime";
import type { OpenClawPluginApi } from "openclaw/plugin-sdk/plugin-runtime";
import {
  applyAdjustments,
  type CookingMethod,
  type PreparationStyle,
} from "../data/cooking-adjustments.js";
import { getDb } from "../db/connection.js";

const NutritionLookupSchema = Type.Object(
  {
    food_name: Type.String({
      description:
        "Food item name. Use Indian food names: 'toor dal', 'chapati', 'chicken curry', 'bhindi masala'",
    }),
    quantity_grams: Type.Number({
      description: "Estimated or confirmed quantity in grams",
    }),
    cooking_method: Type.Optional(
      Type.String({
        description:
          "Cooking method: boiled, steamed, tadka_light, tadka_medium, sauteed, pan_fried, deep_fried, cream_butter_gravy, dry_roasted",
      }),
    ),
    preparation_style: Type.Optional(
      Type.String({
        description: "Preparation style: homemade, restaurant, street_food",
      }),
    ),
  },
  { additionalProperties: false },
);

export function createNutritionLookupTool(api: OpenClawPluginApi) {
  return {
    name: "nutrition_lookup",
    label: "Nutrition Lookup",
    description:
      "Query Indian food nutrition database (IFCT 2017 + INDB + custom recipes). Returns calories, protein, carbs, fat per 100g and scaled to actual quantity. Applies cooking method calorie adjustments.",
    parameters: NutritionLookupSchema,
    execute: async (_toolCallId: string, rawParams: Record<string, unknown>) => {
      const foodName = readStringParam(rawParams, "food_name", { required: true });
      const quantityGrams = readNumberParam(rawParams, "quantity_grams", { required: true });
      const cookingMethod = readStringParam(rawParams, "cooking_method") as
        | CookingMethod
        | undefined;
      const prepStyle = readStringParam(rawParams, "preparation_style") as
        | PreparationStyle
        | undefined;

      const dbPath = (api.pluginConfig as Record<string, unknown>)?.dbPath as string | undefined;
      const db = getDb(dbPath);

      // Search priority: custom > indb > ifct
      const sources = ["custom", "indb", "ifct"];
      let match: Record<string, unknown> | undefined;
      let matchSource = "estimated";

      for (const source of sources) {
        match = db
          .prepare(
            "SELECT * FROM nutrition_db WHERE source = ? AND LOWER(food_name) = LOWER(?) LIMIT 1",
          )
          .get(source, foodName) as Record<string, unknown> | undefined;

        if (!match) {
          match = db
            .prepare(
              "SELECT * FROM nutrition_db WHERE source = ? AND (LOWER(food_name) LIKE LOWER(?) OR LOWER(tags) LIKE LOWER(?)) LIMIT 1",
            )
            .get(source, `%${foodName}%`, `%${foodName}%`) as Record<string, unknown> | undefined;
        }

        if (match) {
          matchSource = source;
          break;
        }
      }

      if (!match) {
        return jsonResult({
          food_name: foodName,
          matched_to: null,
          source: "estimated",
          message: "Not found in nutrition database. Estimate from your knowledge and flag as approximate.",
          quantity_grams: quantityGrams,
        });
      }

      const per100g = {
        calories: Number(match.calories_per_100g) || 0,
        protein: Number(match.protein_per_100g) || 0,
        carbs: Number(match.carbs_per_100g) || 0,
        fat: Number(match.fat_per_100g) || 0,
      };

      const scale = quantityGrams / 100;
      const baseKcal = per100g.calories * scale;
      const adjustedKcal = applyAdjustments(baseKcal, cookingMethod, prepStyle);
      const adjustments: string[] = [];

      if (cookingMethod && cookingMethod !== "boiled" && cookingMethod !== "steamed") {
        adjustments.push(`cooking: ${cookingMethod}`);
      }
      if (prepStyle && prepStyle !== "homemade") {
        const pct = Math.round((adjustedKcal / (baseKcal || 1) - 1) * 100);
        adjustments.push(`style: ${prepStyle} (+${pct}%)`);
      }

      return jsonResult({
        food_name: foodName,
        matched_to: match.food_name,
        source: matchSource,
        per_100g: per100g,
        actual: {
          calories: adjustedKcal,
          protein: Math.round(per100g.protein * scale * 10) / 10,
          carbs: Math.round(per100g.carbs * scale * 10) / 10,
          fat: Math.round(per100g.fat * scale * 10) / 10,
        },
        quantity_grams: quantityGrams,
        adjustments_applied: adjustments,
      });
    },
  };
}
