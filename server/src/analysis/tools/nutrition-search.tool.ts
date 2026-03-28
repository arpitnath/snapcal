import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NutritionItem } from '../../entities/nutrition-item.entity.js';
import { argStr, argNum, type SnapCalTool } from './tool.interface.js';

@Injectable()
export class NutritionSearchTool implements SnapCalTool {
  readonly name = 'nutrition_search';
  readonly description =
    'Fuzzy search the Indian food nutrition database (IFCT + INDB + custom recipes). Returns top matches with similarity scores and macros per 100g. Try alternative names if first search misses.';
  readonly parameters = {
    type: 'object' as const,
    properties: {
      query: {
        type: 'string',
        description:
          'Food name to search. Use Indian names: "roti", "egg bhurji", "aloo matar". Try Hindi and English variants.',
      },
      quantity_grams: {
        type: 'number',
        description: 'Quantity in grams to calculate actual macros',
      },
    },
    required: ['query'] as string[],
  };

  constructor(
    @InjectRepository(NutritionItem)
    private nutritionRepo: Repository<NutritionItem>,
  ) {}

  async execute(
    _userId: string,
    args: Record<string, unknown>,
  ): Promise<string> {
    const query = argStr(args.query);
    const quantityGrams = argNum(args.quantity_grams);

    if (!query) {
      return JSON.stringify({ error: 'No search query provided' });
    }

    // Fuzzy search using pg_trgm
    const matches = await this.nutritionRepo
      .createQueryBuilder('n')
      .select([
        'n.food_name AS food_name',
        'n.source AS source',
        'n.calories_per_100g AS calories_per_100g',
        'n.protein_per_100g AS protein_per_100g',
        'n.carbs_per_100g AS carbs_per_100g',
        'n.fat_per_100g AS fat_per_100g',
        'n.fiber_per_100g AS fiber_per_100g',
        'similarity(n.food_name, :query) AS sim',
      ])
      .where('similarity(n.food_name, :query) > 0.2', { query })
      .orderBy('sim', 'DESC')
      .limit(3)
      .getRawMany<{
        food_name: string;
        source: string;
        calories_per_100g: number | null;
        protein_per_100g: number | null;
        carbs_per_100g: number | null;
        fat_per_100g: number | null;
        fiber_per_100g: number | null;
        sim: number;
      }>();

    if (matches.length === 0) {
      return JSON.stringify({
        query,
        matches: [],
        message:
          'No matches found. Try alternative names (Hindi/English), individual ingredients, or broader terms.',
      });
    }

    const best = matches[0];
    const scale = quantityGrams > 0 ? quantityGrams / 100 : 1;

    return JSON.stringify({
      query,
      best_match: {
        food_name: best.food_name,
        source: best.source,
        similarity: Math.round(Number(best.sim) * 100) / 100,
        per_100g: {
          calories: Number(best.calories_per_100g) || 0,
          protein: Number(best.protein_per_100g) || 0,
          carbs: Number(best.carbs_per_100g) || 0,
          fat: Number(best.fat_per_100g) || 0,
          fiber: Number(best.fiber_per_100g) || 0,
        },
        ...(quantityGrams > 0
          ? {
              actual: {
                quantity_grams: quantityGrams,
                calories: Math.round(
                  (Number(best.calories_per_100g) || 0) * scale,
                ),
                protein:
                  Math.round(
                    (Number(best.protein_per_100g) || 0) * scale * 10,
                  ) / 10,
                carbs:
                  Math.round((Number(best.carbs_per_100g) || 0) * scale * 10) /
                  10,
                fat:
                  Math.round((Number(best.fat_per_100g) || 0) * scale * 10) /
                  10,
              },
            }
          : {}),
      },
      other_matches: matches.slice(1).map((m) => ({
        food_name: m.food_name,
        source: m.source,
        similarity: Math.round(Number(m.sim) * 100) / 100,
      })),
    });
  }
}
