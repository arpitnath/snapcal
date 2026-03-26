import { getDbAdapter } from "./db-adapter.js";
import {
  applyAdjustments,
  type CookingMethod,
  type PreparationStyle,
} from "../data/cooking-adjustments.js";

// SQLite fallback
function sqliteLookup(foodName: string, source: string): Record<string, unknown> | undefined {
  try {
    const { getDb } = require("../db/connection.js");
    const db = getDb();
    const match = db
      .prepare("SELECT * FROM nutrition_db WHERE source = ? AND LOWER(food_name) = LOWER(?) LIMIT 1")
      .get(source, foodName) as Record<string, unknown> | undefined;
    if (match) return match;
    return db
      .prepare("SELECT * FROM nutrition_db WHERE source = ? AND (LOWER(food_name) LIKE LOWER(?) OR LOWER(tags) LIKE LOWER(?)) LIMIT 1")
      .get(source, `%${foodName}%`, `%${foodName}%`) as Record<string, unknown> | undefined;
  } catch {
    return undefined;
  }
}

export const nutritionLookupTool = {
  name: "nutrition_lookup",
  description:
    "Query Indian food nutrition database (IFCT 2017 + INDB + custom recipes). Returns calories, protein, carbs, fat per 100g and scaled to actual quantity. Applies cooking method calorie adjustments.",
  parameters: {
    type: "object" as const,
    properties: {
      food_name: { type: "string", description: "Food item name. Use Indian food names: 'toor dal', 'chapati', 'chicken curry'" },
      quantity_grams: { type: "number", description: "Estimated or confirmed quantity in grams" },
      cooking_method: { type: "string", description: "Cooking method: boiled, steamed, tadka_light, tadka_medium, sauteed, pan_fried, deep_fried, cream_butter_gravy" },
      preparation_style: { type: "string", description: "Preparation style: homemade, restaurant, street_food" },
    },
    required: ["food_name", "quantity_grams"],
  },
  async execute(_callId: string, args: Record<string, unknown>, _signal: AbortSignal) {
    const foodName = String(args.food_name ?? "");
    const quantityGrams = Number(args.quantity_grams ?? 0);
    const cookingMethod = args.cooking_method ? String(args.cooking_method) as CookingMethod : undefined;
    const prepStyle = args.preparation_style ? String(args.preparation_style) as PreparationStyle : undefined;

    const adapter = getDbAdapter();
    const sources = ["custom", "indb", "ifct"];
    let match: Record<string, unknown> | null | undefined = null;
    let matchSource = "estimated";

    for (const source of sources) {
      if (adapter) {
        match = await adapter.nutritionQuery(source, foodName);
      } else {
        match = sqliteLookup(foodName, source);
      }
      if (match) { matchSource = source; break; }
    }

    if (!match) {
      return JSON.stringify({
        food_name: foodName, matched_to: null, source: "estimated",
        message: "Not found in nutrition database. Estimate from your knowledge and flag as approximate.",
        quantity_grams: quantityGrams,
      });
    }

    const caloriesKey = match.caloriesPer100g !== undefined ? "caloriesPer100g" : "calories_per_100g";
    const proteinKey = match.proteinPer100g !== undefined ? "proteinPer100g" : "protein_per_100g";
    const carbsKey = match.carbsPer100g !== undefined ? "carbsPer100g" : "carbs_per_100g";
    const fatKey = match.fatPer100g !== undefined ? "fatPer100g" : "fat_per_100g";
    const nameKey = match.foodName !== undefined ? "foodName" : "food_name";

    const per100g = {
      calories: Number(match[caloriesKey]) || 0,
      protein: Number(match[proteinKey]) || 0,
      carbs: Number(match[carbsKey]) || 0,
      fat: Number(match[fatKey]) || 0,
    };

    const scale = quantityGrams / 100;
    const baseKcal = per100g.calories * scale;
    const adjustedKcal = applyAdjustments(baseKcal, cookingMethod, prepStyle);
    const adjustments: string[] = [];
    if (cookingMethod && cookingMethod !== "boiled" && cookingMethod !== "steamed") adjustments.push(`cooking: ${cookingMethod}`);
    if (prepStyle && prepStyle !== "homemade") adjustments.push(`style: ${prepStyle} (+${Math.round((adjustedKcal / (baseKcal || 1) - 1) * 100)}%)`);

    return JSON.stringify({
      food_name: foodName, matched_to: match[nameKey], source: matchSource,
      per_100g: per100g,
      actual: {
        calories: adjustedKcal,
        protein: Math.round(per100g.protein * scale * 10) / 10,
        carbs: Math.round(per100g.carbs * scale * 10) / 10,
        fat: Math.round(per100g.fat * scale * 10) / 10,
      },
      quantity_grams: quantityGrams, adjustments_applied: adjustments,
    });
  },
};
