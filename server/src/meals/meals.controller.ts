import {
  Controller,
  Get,
  Put,
  Delete,
  Param,
  Query,
  Body,
} from '@nestjs/common';
import { DbService } from '../db/db.service';

@Controller('api/meals')
export class MealsController {
  constructor(private readonly db: DbService) {}

  @Get()
  list(@Query('date') date?: string) {
    const targetDate = date || new Date().toISOString().split('T')[0];
    const meals = this.db.query(
      'SELECT * FROM meals WHERE date = ? ORDER BY time',
      targetDate,
    );
    return meals.map((m: any) => ({
      ...m,
      items: typeof m.items === 'string' ? JSON.parse(m.items) : m.items,
    }));
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    const meal = this.db.get('SELECT * FROM meals WHERE id = ?', id) as any;
    if (!meal) return { error: 'Meal not found' };
    return {
      ...meal,
      items: typeof meal.items === 'string' ? JSON.parse(meal.items) : meal.items,
    };
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() body: any) {
    const existing = this.db.get('SELECT id FROM meals WHERE id = ?', id);
    if (!existing) return { error: 'Meal not found' };

    const items = body.items || [];
    const totals = items.reduce(
      (acc: any, i: any) => ({
        calories: acc.calories + (i.calories || 0),
        protein: acc.protein + (i.protein || 0),
        carbs: acc.carbs + (i.carbs || 0),
        fat: acc.fat + (i.fat || 0),
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 },
    );

    this.db.run(
      `UPDATE meals SET items = ?, total_calories = ?, total_protein = ?, total_carbs = ?, total_fat = ?, meal_type = ? WHERE id = ?`,
      JSON.stringify(items),
      totals.calories,
      totals.protein,
      totals.carbs,
      totals.fat,
      body.meal_type || null,
      id,
    );

    return { status: 'updated', id };
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    this.db.run('DELETE FROM meals WHERE id = ?', id);
    return { status: 'deleted', id };
  }
}
