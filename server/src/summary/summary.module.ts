import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SummaryController } from './summary.controller.js';
import { Meal } from '../entities/meal.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Meal])],
  controllers: [SummaryController],
})
export class SummaryModule {}
