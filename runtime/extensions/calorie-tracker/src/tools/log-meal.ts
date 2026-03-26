import { randomUUID } from "node:crypto";
import { Type } from "@sinclair/typebox";
import { jsonResult, readNumberParam, readStringParam } from "openclaw/plugin-sdk/agent-runtime";
import type { OpenClawPluginApi } from "openclaw/plugin-sdk/plugin-runtime";
import { getDb } from "../db/connection.js";

const MealItemSchema = Type.Object({
  name: Type.String(),
  quantity_grams: Type.Number(),
  calories: Type.Number(),
  protein: Type.Number(),
  carbs: Type.Number(),
  fat: Type.Number(),
  cooking_method: Type.Optional(Type.String()),
  confidence: Type.Optional(Type.Number()),
  source: Type.Optional(Type.String()),
});

const LogMealSchema = Type.Object(
  {
    items: Type.Array(MealItemSchema, {
      description: "Array of food items with nutrition data",
    }),
    meal_type: Type.Optional(
      Type.String({
        description: "Meal type: breakfast, lunch, dinner, snack",
      }),
    ),
    photo_path: Type.Optional(
      Type.String({ description: "Path to the meal photo" }),
    ),
    confidence: Type.Optional(
      Type.Number({ description: "Overall confidence score 0-1" }),
    ),
  },
  { additionalProperties: false },
);

export function createLogMealTool(api: OpenClawPluginApi) {
  return {
    name: "log_meal",
    label: "Log Meal",
    description:
      "Store a meal record with itemized nutrition breakdown. Call this AFTER analyzing the photo, completing any HITL questions, and looking up nutrition for each item via nutrition_lookup. Returns the logged meal with daily running totals.",
    parameters: LogMealSchema,
    execute: async (_toolCallId: string, rawParams: Record<string, unknown>) => {
      const dbPath = (api.pluginConfig as Record<string, unknown>)?.dbPath as string | undefined;
      const db = getDb(dbPath);

      const items = rawParams.items as Array<Record<string, unknown>>;
      const mealType = readStringParam(rawParams, "meal_type") || null;
      const photoPath = readStringParam(rawParams, "photo_path") || null;
      const confidence = readNumberParam(rawParams, "confidence") || null;

      const now = new Date();
      const date = now.toISOString().split("T")[0];
      const time = now.toTimeString().split(" ")[0].slice(0, 5);
      const mealId = randomUUID();

      const totals = items.reduce(
        (acc, item) => ({
          calories: acc.calories + Number(item.calories || 0),
          protein: acc.protein + Number(item.protein || 0),
          carbs: acc.carbs + Number(item.carbs || 0),
          fat: acc.fat + Number(item.fat || 0),
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 },
      );

      db.prepare(
        `INSERT INTO meals (id, date, time, meal_type, photo_path, items,
          total_calories, total_protein, total_carbs, total_fat, confidence)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        mealId,
        date,
        time,
        mealType,
        photoPath,
        JSON.stringify(items),
        Math.round(totals.calories),
        Math.round(totals.protein * 10) / 10,
        Math.round(totals.carbs * 10) / 10,
        Math.round(totals.fat * 10) / 10,
        confidence,
      );

      // Daily totals
      const dayMeals = db
        .prepare(
          "SELECT total_calories, total_protein, total_carbs, total_fat FROM meals WHERE date = ?",
        )
        .all(date) as Array<Record<string, unknown>>;

      const dailyTotals = dayMeals.reduce(
        (acc, m) => ({
          calories: acc.calories + Number(m.total_calories),
          protein: acc.protein + Number(m.total_protein),
          carbs: acc.carbs + Number(m.total_carbs),
          fat: acc.fat + Number(m.total_fat),
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 },
      );

      const profile = db
        .prepare("SELECT daily_calorie_target FROM user_profile WHERE id = 1")
        .get() as Record<string, unknown> | undefined;
      const target = Number(profile?.daily_calorie_target) || 2000;

      return jsonResult({
        status: "logged",
        meal_id: mealId,
        date,
        time,
        meal_type: mealType,
        items: items.map((i) => ({
          name: i.name,
          quantity_grams: i.quantity_grams,
          calories: Math.round(Number(i.calories)),
          protein: Math.round(Number(i.protein) * 10) / 10,
          carbs: Math.round(Number(i.carbs) * 10) / 10,
          fat: Math.round(Number(i.fat) * 10) / 10,
        })),
        meal_totals: {
          calories: Math.round(totals.calories),
          protein: Math.round(totals.protein * 10) / 10,
          carbs: Math.round(totals.carbs * 10) / 10,
          fat: Math.round(totals.fat * 10) / 10,
        },
        daily_totals: {
          calories: Math.round(dailyTotals.calories),
          protein: Math.round(dailyTotals.protein * 10) / 10,
          carbs: Math.round(dailyTotals.carbs * 10) / 10,
          fat: Math.round(dailyTotals.fat * 10) / 10,
          remaining_calories: Math.round(target - dailyTotals.calories),
        },
      });
    },
  };
}
