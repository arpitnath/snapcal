import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NutritionItem } from '../../entities/nutrition-item.entity.js';
import { argStr, argNum, type SnapCalTool } from './tool.interface.js';
import {
  applyAdjustments,
  type CookingMethod,
  type PreparationStyle,
} from './cooking-adjustments.js';

@Injectable()
export class NutritionLookupTool implements SnapCalTool {
  readonly name = 'nutrition_lookup';
  readonly description =
    'Query Indian food nutrition database (IFCT 2017 + INDB + custom recipes). Returns calories, protein, carbs, fat per 100g and scaled to actual quantity. Applies cooking method calorie adjustments.';
  readonly parameters = {
    type: 'object' as const,
    properties: {
      food_name: {
        type: 'string',
        description:
          "Food item name. Use Indian food names: 'toor dal', 'chapati', 'chicken curry'",
      },
      quantity_grams: {
        type: 'number',
        description: 'Estimated or confirmed quantity in grams',
      },
      cooking_method: {
        type: 'string',
        description:
          'Cooking method: boiled, steamed, tadka_light, tadka_medium, sauteed, pan_fried, deep_fried, cream_butter_gravy, dry_roasted, tandoor, dum_cooking, pressure_cooking',
      },
      preparation_style: {
        type: 'string',
        description: 'Preparation style: homemade, restaurant, street_food',
      },
    },
    required: ['food_name', 'quantity_grams'] as string[],
  };

  constructor(
    @InjectRepository(NutritionItem)
    private nutritionRepo: Repository<NutritionItem>,
  ) {}

  async execute(
    _userId: string,
    args: Record<string, unknown>,
  ): Promise<string> {
    const foodName = argStr(args.food_name);
    const quantityGrams = argNum(args.quantity_grams);
    const cookingMethod = args.cooking_method
      ? (argStr(args.cooking_method) as CookingMethod)
      : undefined;
    const prepStyle = args.preparation_style
      ? (argStr(args.preparation_style) as PreparationStyle)
      : undefined;

    const sources = ['custom', 'indb', 'ifct'];
    let match: NutritionItem | null = null;
    let matchSource = 'estimated';

    for (const source of sources) {
      match = await this.nutritionRepo
        .createQueryBuilder('n')
        .where('n.source = :source', { source })
        .andWhere('LOWER(n.food_name) = LOWER(:foodName)', { foodName })
        .getOne();

      if (!match) {
        match = await this.nutritionRepo
          .createQueryBuilder('n')
          .where('n.source = :source', { source })
          .andWhere(
            '(LOWER(n.food_name) LIKE LOWER(:pattern) OR LOWER(n.tags) LIKE LOWER(:pattern))',
            { pattern: `%${foodName}%` },
          )
          .getOne();
      }

      if (match) {
        matchSource = source;
        break;
      }
    }

    if (!match) {
      return JSON.stringify({
        food_name: foodName,
        matched_to: null,
        source: 'estimated',
        message:
          'Not found in nutrition database. Estimate from your knowledge and flag as approximate.',
        quantity_grams: quantityGrams,
      });
    }

    const per100g = {
      calories: Number(match.caloriesPer100g) || 0,
      protein: Number(match.proteinPer100g) || 0,
      carbs: Number(match.carbsPer100g) || 0,
      fat: Number(match.fatPer100g) || 0,
    };

    const scale = quantityGrams / 100;
    const baseKcal = per100g.calories * scale;
    const adjustedKcal = applyAdjustments(baseKcal, cookingMethod, prepStyle);

    const adjustments: string[] = [];
    if (
      cookingMethod &&
      cookingMethod !== 'boiled' &&
      cookingMethod !== 'steamed'
    )
      adjustments.push(`cooking: ${cookingMethod}`);
    if (prepStyle && prepStyle !== 'homemade')
      adjustments.push(
        `style: ${prepStyle} (+${Math.round((adjustedKcal / (baseKcal || 1) - 1) * 100)}%)`,
      );

    return JSON.stringify({
      food_name: foodName,
      matched_to: match.foodName,
      source: matchSource,
      per_100g: per100g,
      actual: {
        calories: adjustedKcal,
        protein: Math.round(per100g.protein * scale * 10) / 10,
        carbs: Math.round(per100g.carbs * scale * 10) / 10,
        fat: Math.round(per100g.fat * scale * 10) / 10,
      },
      quantity_grams: quantityGrams,
      adjustments_applied: adjustments,
    });
  }
}
