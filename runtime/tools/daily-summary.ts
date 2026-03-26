import { getDbAdapter } from "./db-adapter.js";

export const dailySummaryTool = {
  name: "daily_summary",
  description: "Get nutrition totals for a given day. Shows all meals logged, per-meal breakdown, daily totals vs targets, and remaining calorie budget.",
  parameters: {
    type: "object" as const,
    properties: {
      date: { type: "string", description: "ISO date YYYY-MM-DD. Defaults to today." },
    },
    required: [] as string[],
  },
  async execute(_callId: string, args: Record<string, unknown>, _signal: AbortSignal) {
    const date = String(args.date ?? "") || new Date().toISOString().split("T")[0];
    const adapter = getDbAdapter();

    if (adapter) {
      // PostgreSQL path
      const meals = await adapter.getMealsByDate(date);
      const profile = await adapter.getUserProfile();

      const target = Number(profile?.dailyCalorieTarget || profile?.daily_calorie_target) || 2000;
      const proteinPct = Number(profile?.proteinTargetPct || profile?.protein_target_pct) || 30;
      const carbsPct = Number(profile?.carbsTargetPct || profile?.carbs_target_pct) || 40;
      const fatPct = Number(profile?.fatTargetPct || profile?.fat_target_pct) || 30;

      type Macros = { calories: number; protein: number; carbs: number; fat: number };
      const totals = meals.reduce<Macros>((acc, m) => ({
        calories: acc.calories + Number(m.totalCalories || m.total_calories || 0),
        protein: acc.protein + Number(m.totalProtein || m.total_protein || 0),
        carbs: acc.carbs + Number(m.totalCarbs || m.total_carbs || 0),
        fat: acc.fat + Number(m.totalFat || m.total_fat || 0),
      }), { calories: 0, protein: 0, carbs: 0, fat: 0 });

      const proteinTarget = Math.round((target * proteinPct) / 100 / 4);
      const carbsTarget = Math.round((target * carbsPct) / 100 / 4);
      const fatTarget = Math.round((target * fatPct) / 100 / 9);

      const mealSummaries = meals.map((m) => {
        const items = m.items as Array<Record<string, unknown>> || [];
        const itemNames = Array.isArray(items) ? items.map((i) => i.name).join(" + ") : "unknown";
        return {
          id: m.id, time: m.time, meal_type: m.mealType || m.meal_type,
          items_summary: itemNames,
          calories: Math.round(Number(m.totalCalories || m.total_calories || 0)),
          protein: Math.round(Number(m.totalProtein || m.total_protein || 0) * 10) / 10,
          carbs: Math.round(Number(m.totalCarbs || m.total_carbs || 0) * 10) / 10,
          fat: Math.round(Number(m.totalFat || m.total_fat || 0) * 10) / 10,
        };
      });

      return JSON.stringify({
        date, meals: mealSummaries, meal_count: meals.length,
        totals: { calories: Math.round(totals.calories), protein: Math.round(totals.protein * 10) / 10, carbs: Math.round(totals.carbs * 10) / 10, fat: Math.round(totals.fat * 10) / 10 },
        targets: { calories: target, protein: proteinTarget, carbs: carbsTarget, fat: fatTarget },
        remaining: { calories: Math.round(target - totals.calories), protein: Math.round((proteinTarget - totals.protein) * 10) / 10, carbs: Math.round((carbsTarget - totals.carbs) * 10) / 10, fat: Math.round((fatTarget - totals.fat) * 10) / 10 },
      });
    }

    // SQLite fallback
    const { getDb } = await import("../db/connection.js");
    const db = getDb();

    const meals = db.prepare(
      "SELECT id, time, meal_type, items, total_calories, total_protein, total_carbs, total_fat FROM meals WHERE date = ? ORDER BY time"
    ).all(date) as Array<Record<string, unknown>>;

    const profile = db.prepare("SELECT * FROM user_profile WHERE id = 1").get() as Record<string, unknown> | undefined;
    const target = Number(profile?.daily_calorie_target) || 2000;
    const proteinPct = Number(profile?.protein_target_pct) || 30;
    const carbsPct = Number(profile?.carbs_target_pct) || 40;
    const fatPct = Number(profile?.fat_target_pct) || 30;

    type Macros = { calories: number; protein: number; carbs: number; fat: number };
    const totals = meals.reduce<Macros>((acc, m) => ({
      calories: acc.calories + Number(m.total_calories),
      protein: acc.protein + Number(m.total_protein),
      carbs: acc.carbs + Number(m.total_carbs),
      fat: acc.fat + Number(m.total_fat),
    }), { calories: 0, protein: 0, carbs: 0, fat: 0 });

    const proteinTarget = Math.round((target * proteinPct) / 100 / 4);
    const carbsTarget = Math.round((target * carbsPct) / 100 / 4);
    const fatTarget = Math.round((target * fatPct) / 100 / 9);

    const mealSummaries = meals.map((m) => {
      const items = typeof m.items === "string" ? JSON.parse(m.items as string) : m.items;
      const itemNames = Array.isArray(items) ? items.map((i: Record<string, unknown>) => i.name).join(" + ") : "unknown";
      return { id: m.id, time: m.time, meal_type: m.meal_type, items_summary: itemNames,
        calories: Math.round(Number(m.total_calories)), protein: Math.round(Number(m.total_protein) * 10) / 10,
        carbs: Math.round(Number(m.total_carbs) * 10) / 10, fat: Math.round(Number(m.total_fat) * 10) / 10,
      };
    });

    return JSON.stringify({
      date, meals: mealSummaries, meal_count: meals.length,
      totals: { calories: Math.round(totals.calories), protein: Math.round(totals.protein * 10) / 10, carbs: Math.round(totals.carbs * 10) / 10, fat: Math.round(totals.fat * 10) / 10 },
      targets: { calories: target, protein: proteinTarget, carbs: carbsTarget, fat: fatTarget },
      remaining: { calories: Math.round(target - totals.calories), protein: Math.round((proteinTarget - totals.protein) * 10) / 10, carbs: Math.round((carbsTarget - totals.carbs) * 10) / 10, fat: Math.round((fatTarget - totals.fat) * 10) / 10 },
    });
  },
};
