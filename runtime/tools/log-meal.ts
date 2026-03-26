import { randomUUID } from "node:crypto";
import { getDbAdapter } from "./db-adapter.js";

export const logMealTool = {
  name: "log_meal",
  description: "Store a meal record with itemized nutrition breakdown. Call this AFTER analyzing the photo, completing any HITL questions, and looking up nutrition for each item via nutrition_lookup. Returns the logged meal with daily running totals.",
  parameters: {
    type: "object" as const,
    properties: {
      items: {
        type: "array",
        description: "Array of food items with nutrition data",
        items: {
          type: "object",
          properties: {
            name: { type: "string" },
            quantity_grams: { type: "number" },
            calories: { type: "number" },
            protein: { type: "number" },
            carbs: { type: "number" },
            fat: { type: "number" },
            cooking_method: { type: "string" },
            confidence: { type: "number" },
            source: { type: "string" },
          },
        },
      },
      meal_type: { type: "string", description: "Meal type: breakfast, lunch, dinner, snack" },
      photo_path: { type: "string", description: "Path to the meal photo" },
      confidence: { type: "number", description: "Overall confidence score 0-1" },
    },
    required: ["items"],
  },
  async execute(_callId: string, args: Record<string, unknown>, _signal: AbortSignal) {
    const adapter = getDbAdapter();
    const items = args.items as Array<Record<string, unknown>>;
    const mealType = args.meal_type ? String(args.meal_type) : null;
    const photoPath = args.photo_path ? String(args.photo_path) : null;
    const confidence = args.confidence ? Number(args.confidence) : null;

    const now = new Date();
    const date = now.toISOString().split("T")[0];
    const time = now.toTimeString().split(" ")[0].slice(0, 5);
    const mealId = randomUUID();

    type Macros = { calories: number; protein: number; carbs: number; fat: number };
    const totals = items.reduce<Macros>((acc, item) => ({
      calories: acc.calories + Number(item.calories || 0),
      protein: acc.protein + Number(item.protein || 0),
      carbs: acc.carbs + Number(item.carbs || 0),
      fat: acc.fat + Number(item.fat || 0),
    }), { calories: 0, protein: 0, carbs: 0, fat: 0 });

    if (adapter) {
      // PostgreSQL path via adapter
      await adapter.insertMeal({
        id: mealId, date, time, mealType, photoPath, items,
        totalCalories: Math.round(totals.calories),
        totalProtein: Math.round(totals.protein * 10) / 10,
        totalCarbs: Math.round(totals.carbs * 10) / 10,
        totalFat: Math.round(totals.fat * 10) / 10,
        confidence,
      });

      const dayMeals = await adapter.getMealsByDate(date);
      const dailyTotals = dayMeals.reduce<Macros>((acc, m) => ({
        calories: acc.calories + Number(m.totalCalories || m.total_calories || 0),
        protein: acc.protein + Number(m.totalProtein || m.total_protein || 0),
        carbs: acc.carbs + Number(m.totalCarbs || m.total_carbs || 0),
        fat: acc.fat + Number(m.totalFat || m.total_fat || 0),
      }), { calories: 0, protein: 0, carbs: 0, fat: 0 });

      const profile = await adapter.getUserProfile();
      const target = Number(profile?.dailyCalorieTarget || profile?.daily_calorie_target) || 2000;

      return JSON.stringify({
        status: "logged", meal_id: mealId, date, time, meal_type: mealType,
        items: items.map((i) => ({
          name: i.name, quantity_grams: i.quantity_grams,
          calories: Math.round(Number(i.calories)), protein: Math.round(Number(i.protein) * 10) / 10,
          carbs: Math.round(Number(i.carbs) * 10) / 10, fat: Math.round(Number(i.fat) * 10) / 10,
        })),
        meal_totals: { calories: Math.round(totals.calories), protein: Math.round(totals.protein * 10) / 10, carbs: Math.round(totals.carbs * 10) / 10, fat: Math.round(totals.fat * 10) / 10 },
        daily_totals: { calories: Math.round(dailyTotals.calories), remaining_calories: Math.round(target - dailyTotals.calories) },
      });
    }

    // SQLite fallback
    const { getDb } = await import("../db/connection.js");
    const db = getDb();

    db.prepare(
      `INSERT INTO meals (id, date, time, meal_type, photo_path, items, total_calories, total_protein, total_carbs, total_fat, confidence) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(mealId, date, time, mealType, photoPath, JSON.stringify(items),
      Math.round(totals.calories), Math.round(totals.protein * 10) / 10,
      Math.round(totals.carbs * 10) / 10, Math.round(totals.fat * 10) / 10, confidence);

    const dayMeals = db.prepare(
      "SELECT total_calories, total_protein, total_carbs, total_fat FROM meals WHERE date = ?"
    ).all(date) as Array<Record<string, unknown>>;

    const dailyTotals = dayMeals.reduce<Macros>((acc, m) => ({
      calories: acc.calories + Number(m.total_calories),
      protein: acc.protein + Number(m.total_protein),
      carbs: acc.carbs + Number(m.total_carbs),
      fat: acc.fat + Number(m.total_fat),
    }), { calories: 0, protein: 0, carbs: 0, fat: 0 });

    const profile = db.prepare("SELECT daily_calorie_target FROM user_profile WHERE id = 1").get() as Record<string, unknown> | undefined;
    const target = Number(profile?.daily_calorie_target) || 2000;

    return JSON.stringify({
      status: "logged", meal_id: mealId, date, time, meal_type: mealType,
      items: items.map((i) => ({
        name: i.name, quantity_grams: i.quantity_grams,
        calories: Math.round(Number(i.calories)), protein: Math.round(Number(i.protein) * 10) / 10,
        carbs: Math.round(Number(i.carbs) * 10) / 10, fat: Math.round(Number(i.fat) * 10) / 10,
      })),
      meal_totals: { calories: Math.round(totals.calories), protein: Math.round(totals.protein * 10) / 10, carbs: Math.round(totals.carbs * 10) / 10, fat: Math.round(totals.fat * 10) / 10 },
      daily_totals: { calories: Math.round(dailyTotals.calories), remaining_calories: Math.round(target - dailyTotals.calories) },
    });
  },
};
