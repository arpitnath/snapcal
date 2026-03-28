import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Meal } from '../../entities/meal.entity.js';
import { User } from '../../entities/user.entity.js';
import type { SnapCalTool } from './tool.interface.js';

@Injectable()
export class LogMealTool implements SnapCalTool {
  readonly name = 'log_meal';
  readonly description =
    'Store a meal record with itemized nutrition breakdown. Call this AFTER analyzing the photo and looking up nutrition for each item. Returns the logged meal with daily running totals.';
  readonly parameters = {
    type: 'object' as const,
    properties: {
      items: {
        type: 'array',
        description: 'Array of food items with nutrition data',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            quantity_grams: { type: 'number' },
            calories: { type: 'number' },
            protein: { type: 'number' },
            carbs: { type: 'number' },
            fat: { type: 'number' },
            cooking_method: { type: 'string' },
            confidence: { type: 'number' },
            source: { type: 'string' },
          },
        },
      },
      meal_type: {
        type: 'string',
        description: 'Meal type: breakfast, lunch, dinner, snack',
      },
      photo_path: { type: 'string', description: 'Path to the meal photo' },
      confidence: {
        type: 'number',
        description: 'Overall confidence score 0-1',
      },
    },
    required: ['items'] as string[],
  };

  constructor(
    @InjectRepository(Meal) private mealsRepo: Repository<Meal>,
    @InjectRepository(User) private usersRepo: Repository<User>,
  ) {}

  async execute(
    userId: string,
    args: Record<string, unknown>,
  ): Promise<string> {
    const items = args.items as Array<Record<string, unknown>>;
    const mealType = typeof args.meal_type === 'string' ? args.meal_type : null;
    const photoPath =
      typeof args.photo_path === 'string' ? args.photo_path : null;
    const confidence = args.confidence ? Number(args.confidence) : null;

    const now = new Date();
    const date = now.toISOString().split('T')[0];
    const time = now.toTimeString().split(' ')[0].slice(0, 5);

    type Macros = {
      calories: number;
      protein: number;
      carbs: number;
      fat: number;
    };
    const totals = items.reduce<Macros>(
      (acc, item) => ({
        calories: acc.calories + Number(item.calories || 0),
        protein: acc.protein + Number(item.protein || 0),
        carbs: acc.carbs + Number(item.carbs || 0),
        fat: acc.fat + Number(item.fat || 0),
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 },
    );

    const meal = this.mealsRepo.create({
      userId,
      date,
      time,
      mealType,
      photoPath,
      items: items,
      totalCalories: Math.round(totals.calories),
      totalProtein: Math.round(totals.protein * 10) / 10,
      totalCarbs: Math.round(totals.carbs * 10) / 10,
      totalFat: Math.round(totals.fat * 10) / 10,
      confidence,
    });
    const saved = await this.mealsRepo.save(meal);

    const dayMeals = await this.mealsRepo.find({
      where: { userId, date },
    });
    const dailyTotals = dayMeals.reduce<Macros>(
      (acc, m) => ({
        calories: acc.calories + Number(m.totalCalories),
        protein: acc.protein + Number(m.totalProtein),
        carbs: acc.carbs + Number(m.totalCarbs),
        fat: acc.fat + Number(m.totalFat),
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 },
    );

    const user = await this.usersRepo.findOne({ where: { id: userId } });
    const target = user?.dailyCalorieTarget ?? 2000;

    return JSON.stringify({
      status: 'logged',
      meal_id: saved.id,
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
        remaining_calories: Math.round(target - dailyTotals.calories),
      },
    });
  }
}
