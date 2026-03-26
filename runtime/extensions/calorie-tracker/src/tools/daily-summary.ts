import { Type } from "@sinclair/typebox";
import { jsonResult, readStringParam } from "openclaw/plugin-sdk/agent-runtime";
import type { OpenClawPluginApi } from "openclaw/plugin-sdk/plugin-runtime";
import { getDb } from "../db/connection.js";

const DailySummarySchema = Type.Object(
  {
    date: Type.Optional(
      Type.String({ description: "ISO date YYYY-MM-DD. Defaults to today." }),
    ),
  },
  { additionalProperties: false },
);

export function createDailySummaryTool(api: OpenClawPluginApi) {
  return {
    name: "daily_summary",
    label: "Daily Summary",
    description:
      "Get nutrition totals for a given day. Shows all meals logged, per-meal breakdown, daily totals vs targets, and remaining calorie budget.",
    parameters: DailySummarySchema,
    execute: async (_toolCallId: string, rawParams: Record<string, unknown>) => {
      const dateParam = readStringParam(rawParams, "date");
      const date = dateParam || new Date().toISOString().split("T")[0];

      const dbPath = (api.pluginConfig as Record<string, unknown>)?.dbPath as string | undefined;
      const db = getDb(dbPath);

      const meals = db
        .prepare(
          "SELECT id, time, meal_type, items, total_calories, total_protein, total_carbs, total_fat FROM meals WHERE date = ? ORDER BY time",
        )
        .all(date) as Array<Record<string, unknown>>;

      const profile = db.prepare("SELECT * FROM user_profile WHERE id = 1").get() as
        | Record<string, unknown>
        | undefined;
      const target = Number(profile?.daily_calorie_target) || 2000;
      const proteinPct = Number(profile?.protein_target_pct) || 30;
      const carbsPct = Number(profile?.carbs_target_pct) || 40;
      const fatPct = Number(profile?.fat_target_pct) || 30;

      const totals = meals.reduce(
        (acc, m) => ({
          calories: acc.calories + Number(m.total_calories),
          protein: acc.protein + Number(m.total_protein),
          carbs: acc.carbs + Number(m.total_carbs),
          fat: acc.fat + Number(m.total_fat),
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 },
      );

      const proteinTarget = Math.round((target * proteinPct) / 100 / 4);
      const carbsTarget = Math.round((target * carbsPct) / 100 / 4);
      const fatTarget = Math.round((target * fatPct) / 100 / 9);

      const mealSummaries = meals.map((m) => {
        const items =
          typeof m.items === "string" ? JSON.parse(m.items as string) : m.items;
        const itemNames = Array.isArray(items)
          ? items.map((i: Record<string, unknown>) => i.name).join(" + ")
          : "unknown";
        return {
          id: m.id,
          time: m.time,
          meal_type: m.meal_type,
          items_summary: itemNames,
          calories: Math.round(Number(m.total_calories)),
          protein: Math.round(Number(m.total_protein) * 10) / 10,
          carbs: Math.round(Number(m.total_carbs) * 10) / 10,
          fat: Math.round(Number(m.total_fat) * 10) / 10,
        };
      });

      return jsonResult({
        date,
        meals: mealSummaries,
        meal_count: meals.length,
        totals: {
          calories: Math.round(totals.calories),
          protein: Math.round(totals.protein * 10) / 10,
          carbs: Math.round(totals.carbs * 10) / 10,
          fat: Math.round(totals.fat * 10) / 10,
        },
        targets: {
          calories: target,
          protein: proteinTarget,
          carbs: carbsTarget,
          fat: fatTarget,
        },
        remaining: {
          calories: Math.round(target - totals.calories),
          protein: Math.round((proteinTarget - totals.protein) * 10) / 10,
          carbs: Math.round((carbsTarget - totals.carbs) * 10) / 10,
          fat: Math.round((fatTarget - totals.fat) * 10) / 10,
        },
      });
    },
  };
}
