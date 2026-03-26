import { Controller, Post, Body } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DbService } from '../db/db.service';

@Controller('api/analyze')
export class AnalysisController {
  constructor(private readonly db: DbService) {}

  @Post()
  analyze(@Body() body: { photo?: string }) {
    // TODO: proxy to OpenClaw gateway POST /v1/chat/completions
    // For now return mock analysis for an Indian meal
    return {
      items: [
        {
          name: 'Dal tadka',
          quantity_grams: 200,
          calories: 180,
          protein: 9,
          carbs: 24,
          fat: 5,
          confidence: 0.92,
          source: 'custom',
        },
        {
          name: 'Steamed rice',
          quantity_grams: 250,
          calories: 328,
          protein: 6,
          carbs: 72,
          fat: 0.8,
          confidence: 0.95,
          source: 'ifct',
        },
        {
          name: 'Roti (plain)',
          quantity_grams: 70,
          calories: 220,
          protein: 6,
          carbs: 44,
          fat: 2,
          confidence: 0.9,
          source: 'custom',
        },
      ],
      hitl_questions: [
        {
          id: 'q1',
          question: 'Is this mutton or chicken?',
          type: 'single_choice',
          options: ['Mutton', 'Chicken'],
        },
        {
          id: 'q2',
          question: 'Homemade or restaurant?',
          type: 'binary',
          options: ['Homemade', 'Restaurant'],
        },
      ],
      total_calories: 728,
      confidence: 0.88,
    };
  }

  @Post('confirm')
  confirm(
    @Body()
    body: {
      items: Array<{
        name: string;
        quantity_grams: number;
        calories: number;
        protein: number;
        carbs: number;
        fat: number;
        cooking_method?: string;
        confidence?: number;
        source?: string;
      }>;
      meal_type?: string;
      hitl_answers?: Record<string, string>;
    },
  ) {
    const items = body.items || [];
    const now = new Date();
    const date = now.toISOString().split('T')[0];
    const time = now.toTimeString().split(' ')[0].slice(0, 5);
    const mealId = randomUUID();

    const totals = items.reduce(
      (acc, i) => ({
        calories: acc.calories + (i.calories || 0),
        protein: acc.protein + (i.protein || 0),
        carbs: acc.carbs + (i.carbs || 0),
        fat: acc.fat + (i.fat || 0),
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 },
    );

    this.db.run(
      `INSERT INTO meals (id, date, time, meal_type, items, total_calories, total_protein, total_carbs, total_fat, confidence, hitl_questions_asked)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      mealId,
      date,
      time,
      body.meal_type || null,
      JSON.stringify(items),
      Math.round(totals.calories),
      Math.round(totals.protein * 10) / 10,
      Math.round(totals.carbs * 10) / 10,
      Math.round(totals.fat * 10) / 10,
      0.92,
      body.hitl_answers ? Object.keys(body.hitl_answers).length : 0,
    );

    // Get daily totals
    const dayMeals = this.db.query<{
      total_calories: number;
      total_protein: number;
      total_carbs: number;
      total_fat: number;
    }>(
      'SELECT total_calories, total_protein, total_carbs, total_fat FROM meals WHERE date = ?',
      date,
    );

    const dailyTotals = dayMeals.reduce(
      (acc, m) => ({
        calories: acc.calories + m.total_calories,
        protein: acc.protein + m.total_protein,
        carbs: acc.carbs + m.total_carbs,
        fat: acc.fat + m.total_fat,
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 },
    );

    const profile = this.db.get<{ daily_calorie_target: number }>(
      'SELECT daily_calorie_target FROM user_profile WHERE id = 1',
    );
    const target = profile?.daily_calorie_target || 2000;

    return {
      status: 'logged',
      meal_id: mealId,
      date,
      time,
      meal_type: body.meal_type,
      items: items.map((i) => ({
        name: i.name,
        quantity_grams: i.quantity_grams,
        calories: Math.round(i.calories),
        protein: Math.round(i.protein * 10) / 10,
        carbs: Math.round(i.carbs * 10) / 10,
        fat: Math.round(i.fat * 10) / 10,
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
    };
  }
}
