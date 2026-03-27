import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Meal } from '../../entities/meal.entity.js';
import { User } from '../../entities/user.entity.js';
import type { SnapCalTool } from './tool.interface.js';

@Injectable()
export class DailySummaryTool implements SnapCalTool {
  readonly name = 'daily_summary';
  readonly description =
    'Get nutrition totals for a given day. Shows all meals logged, per-meal breakdown, daily totals vs targets, and remaining calorie budget.';
  readonly parameters = {
    type: 'object' as const,
    properties: {
      date: {
        type: 'string',
        description: 'ISO date YYYY-MM-DD. Defaults to today.',
      },
    },
    required: [] as string[],
  };

  constructor(
    @InjectRepository(Meal) private mealsRepo: Repository<Meal>,
    @InjectRepository(User) private usersRepo: Repository<User>,
  ) {}

  async execute(
    userId: string,
    args: Record<string, unknown>,
  ): Promise<string> {
    const date =
      String(args.date ?? '') || new Date().toISOString().split('T')[0];

    const meals = await this.mealsRepo.find({
      where: { userId, date },
      order: { time: 'ASC' },
    });

    const user = await this.usersRepo.findOne({ where: { id: userId } });
    const target = user?.dailyCalorieTarget ?? 2000;
    const proteinPct = user?.proteinTargetPct ?? 30;
    const carbsPct = user?.carbsTargetPct ?? 40;
    const fatPct = user?.fatTargetPct ?? 30;

    type Macros = {
      calories: number;
      protein: number;
      carbs: number;
      fat: number;
    };
    const totals = meals.reduce<Macros>(
      (acc, m) => ({
        calories: acc.calories + Number(m.totalCalories),
        protein: acc.protein + Number(m.totalProtein),
        carbs: acc.carbs + Number(m.totalCarbs),
        fat: acc.fat + Number(m.totalFat),
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 },
    );

    const proteinTarget = Math.round((target * proteinPct) / 100 / 4);
    const carbsTarget = Math.round((target * carbsPct) / 100 / 4);
    const fatTarget = Math.round((target * fatPct) / 100 / 9);

    const mealSummaries = meals.map((m) => {
      const items = m.items;
      const itemNames = Array.isArray(items)
        ? items.map((i: Record<string, unknown>) => i.name).join(' + ')
        : 'unknown';
      return {
        id: m.id,
        time: m.time,
        meal_type: m.mealType,
        items_summary: itemNames,
        calories: Math.round(Number(m.totalCalories)),
        protein: Math.round(Number(m.totalProtein) * 10) / 10,
        carbs: Math.round(Number(m.totalCarbs) * 10) / 10,
        fat: Math.round(Number(m.totalFat) * 10) / 10,
      };
    });

    return JSON.stringify({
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
  }
}
