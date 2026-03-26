import { Controller, Get, Query } from '@nestjs/common';
import { DbService } from '../db/db.service';

@Controller('api/summary')
export class SummaryController {
  constructor(private readonly db: DbService) {}

  @Get()
  daily(@Query('date') date?: string) {
    const targetDate = date || new Date().toISOString().split('T')[0];

    const meals = this.db.query<{
      id: string;
      time: string;
      meal_type: string;
      items: string;
      total_calories: number;
      total_protein: number;
      total_carbs: number;
      total_fat: number;
    }>(
      'SELECT id, time, meal_type, items, total_calories, total_protein, total_carbs, total_fat FROM meals WHERE date = ? ORDER BY time',
      targetDate,
    );

    const profile = this.db.get<{
      daily_calorie_target: number;
      protein_target_pct: number;
      carbs_target_pct: number;
      fat_target_pct: number;
    }>('SELECT * FROM user_profile WHERE id = 1');

    const target = profile?.daily_calorie_target || 2000;
    const proteinPct = profile?.protein_target_pct || 30;
    const carbsPct = profile?.carbs_target_pct || 40;
    const fatPct = profile?.fat_target_pct || 30;

    const totals = meals.reduce(
      (acc, m) => ({
        calories: acc.calories + m.total_calories,
        protein: acc.protein + m.total_protein,
        carbs: acc.carbs + m.total_carbs,
        fat: acc.fat + m.total_fat,
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 },
    );

    const proteinTarget = Math.round((target * proteinPct) / 100 / 4);
    const carbsTarget = Math.round((target * carbsPct) / 100 / 4);
    const fatTarget = Math.round((target * fatPct) / 100 / 9);

    return {
      date: targetDate,
      meals: meals.map((m) => {
        const items =
          typeof m.items === 'string' ? JSON.parse(m.items) : m.items;
        const itemNames = Array.isArray(items)
          ? items.map((i: any) => i.name).join(' + ')
          : 'unknown';
        return {
          id: m.id,
          time: m.time,
          meal_type: m.meal_type,
          items_summary: itemNames,
          calories: Math.round(m.total_calories),
          protein: Math.round(m.total_protein * 10) / 10,
          carbs: Math.round(m.total_carbs * 10) / 10,
          fat: Math.round(m.total_fat * 10) / 10,
        };
      }),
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
    };
  }

  @Get('week')
  week() {
    const days: Array<{ date: string; calories: number; protein: number; carbs: number; fat: number; meal_count: number }> = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];

      const row = this.db.get<{
        total_cal: number;
        total_pro: number;
        total_carb: number;
        total_fat: number;
        cnt: number;
      }>(
        'SELECT COALESCE(SUM(total_calories),0) as total_cal, COALESCE(SUM(total_protein),0) as total_pro, COALESCE(SUM(total_carbs),0) as total_carb, COALESCE(SUM(total_fat),0) as total_fat, COUNT(*) as cnt FROM meals WHERE date = ?',
        dateStr,
      );

      days.push({
        date: dateStr,
        calories: Math.round(row?.total_cal || 0),
        protein: Math.round((row?.total_pro || 0) * 10) / 10,
        carbs: Math.round((row?.total_carb || 0) * 10) / 10,
        fat: Math.round((row?.total_fat || 0) * 10) / 10,
        meal_count: row?.cnt || 0,
      });
    }

    return { days };
  }
}
