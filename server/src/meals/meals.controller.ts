import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Query,
  Body,
  UseGuards,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Meal } from '../entities/meal.entity.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../decorators/user.decorator.js';
import { User } from '../entities/user.entity.js';

@Controller('api/meals')
@UseGuards(JwtAuthGuard)
export class MealsController {
  constructor(
    @InjectRepository(Meal)
    private mealsRepository: Repository<Meal>,
  ) {}

  @Get()
  async list(@CurrentUser() user: User, @Query('date') date?: string) {
    const targetDate = date || new Date().toISOString().split('T')[0];
    return this.mealsRepository.find({
      where: { userId: user.id, date: targetDate },
      order: { time: 'ASC' },
    });
  }

  @Post()
  async quickLog(
    @CurrentUser() user: User,
    @Body() body: { items: Record<string, unknown>[]; mealType?: string },
  ) {
    const items = body.items || [];
    type Macros = { calories: number; protein: number; carbs: number; fat: number };
    const totals = items.reduce<Macros>(
      (acc, i) => ({
        calories: acc.calories + Number(i.calories || 0),
        protein: acc.protein + Number(i.protein || 0),
        carbs: acc.carbs + Number(i.carbs || 0),
        fat: acc.fat + Number(i.fat || 0),
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 },
    );

    const now = new Date();
    const meal = this.mealsRepository.create({
      userId: user.id,
      date: now.toISOString().split('T')[0],
      time: now.toTimeString().split(' ')[0].slice(0, 5),
      mealType: body.mealType || null,
      items: items as any,
      totalCalories: totals.calories,
      totalProtein: totals.protein,
      totalCarbs: totals.carbs,
      totalFat: totals.fat,
    });

    const saved = await this.mealsRepository.save(meal);
    return { status: 'logged', id: saved.id };
  }

  @Get(':id')
  async findOne(@CurrentUser() user: User, @Param('id') id: string) {
    const meal = await this.mealsRepository.findOne({
      where: { id, userId: user.id },
    });
    if (!meal) return { error: 'Meal not found' };
    return meal;
  }

  @Put(':id')
  async update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: { items?: Record<string, unknown>[]; meal_type?: string },
  ) {
    const meal = await this.mealsRepository.findOne({
      where: { id, userId: user.id },
    });
    if (!meal) return { error: 'Meal not found' };

    const items = body.items || [];
    type Macros = { calories: number; protein: number; carbs: number; fat: number };
    const totals = items.reduce<Macros>(
      (acc, i) => ({
        calories: acc.calories + Number(i.calories || 0),
        protein: acc.protein + Number(i.protein || 0),
        carbs: acc.carbs + Number(i.carbs || 0),
        fat: acc.fat + Number(i.fat || 0),
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 },
    );

    await this.mealsRepository.update(id, {
      items: items as any,
      totalCalories: totals.calories,
      totalProtein: totals.protein,
      totalCarbs: totals.carbs,
      totalFat: totals.fat,
      mealType: body.meal_type || meal.mealType,
    });

    return { status: 'updated', id };
  }

  @Delete(':id')
  async remove(@CurrentUser() user: User, @Param('id') id: string) {
    await this.mealsRepository.delete({ id, userId: user.id });
    return { status: 'deleted', id };
  }
}
