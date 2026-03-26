import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MealsController } from './meals.controller.js';
import { Meal } from '../entities/meal.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Meal])],
  controllers: [MealsController],
})
export class MealsModule {}
