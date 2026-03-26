import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Meal } from '../entities/meal.entity.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../decorators/user.decorator.js';
import { User } from '../entities/user.entity.js';

@Controller('api/summary')
@UseGuards(JwtAuthGuard)
export class SummaryController {
  constructor(
    @InjectRepository(Meal)
    private mealsRepository: Repository<Meal>,
  ) {}

  @Get()
  async daily(@CurrentUser() user: User, @Query('date') date?: string) {
    const targetDate = date || new Date().toISOString().split('T')[0];

    const meals = await this.mealsRepository.find({
      where: { userId: user.id, date: targetDate },
      order: { time: 'ASC' },
    });

    const target = user.dailyCalorieTarget || 2000;
    const proteinPct = user.proteinTargetPct || 30;
    const carbsPct = user.carbsTargetPct || 40;
    const fatPct = user.fatTargetPct || 30;

    const totals = meals.reduce(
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

    return {
      date: targetDate,
      meals: meals.map((m) => {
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
  async week(@CurrentUser() user: User) {
    const days: Array<{
      date: string;
      calories: number;
      protein: number;
      carbs: number;
      fat: number;
      meal_count: number;
    }> = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];

      const meals = await this.mealsRepository.find({
        where: { userId: user.id, date: dateStr },
      });

      const totals = meals.reduce(
        (acc, m) => ({
          calories: acc.calories + Number(m.totalCalories),
          protein: acc.protein + Number(m.totalProtein),
          carbs: acc.carbs + Number(m.totalCarbs),
          fat: acc.fat + Number(m.totalFat),
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 },
      );

      days.push({
        date: dateStr,
        calories: Math.round(totals.calories),
        protein: Math.round(totals.protein * 10) / 10,
        carbs: Math.round(totals.carbs * 10) / 10,
        fat: Math.round(totals.fat * 10) / 10,
        meal_count: meals.length,
      });
    }

    return { days };
  }
}
