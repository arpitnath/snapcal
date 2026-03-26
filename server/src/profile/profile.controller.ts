import { Controller, Get, Put, Body } from '@nestjs/common';
import { DbService } from '../db/db.service';

@Controller('api/profile')
export class ProfileController {
  constructor(private readonly db: DbService) {}

  @Get()
  get() {
    return (
      this.db.get('SELECT * FROM user_profile WHERE id = 1') || {
        daily_calorie_target: 2000,
        protein_target_pct: 30,
        carbs_target_pct: 40,
        fat_target_pct: 30,
        region: 'north_indian',
        cooking_style: 'homemade_moderate_oil',
      }
    );
  }

  @Put()
  update(
    @Body()
    body: {
      name?: string;
      daily_calorie_target?: number;
      protein_target_pct?: number;
      carbs_target_pct?: number;
      fat_target_pct?: number;
      region?: string;
      cooking_style?: string;
    },
  ) {
    const fields: string[] = [];
    const values: unknown[] = [];

    if (body.name !== undefined) { fields.push('name = ?'); values.push(body.name); }
    if (body.daily_calorie_target !== undefined) { fields.push('daily_calorie_target = ?'); values.push(body.daily_calorie_target); }
    if (body.protein_target_pct !== undefined) { fields.push('protein_target_pct = ?'); values.push(body.protein_target_pct); }
    if (body.carbs_target_pct !== undefined) { fields.push('carbs_target_pct = ?'); values.push(body.carbs_target_pct); }
    if (body.fat_target_pct !== undefined) { fields.push('fat_target_pct = ?'); values.push(body.fat_target_pct); }
    if (body.region !== undefined) { fields.push('region = ?'); values.push(body.region); }
    if (body.cooking_style !== undefined) { fields.push('cooking_style = ?'); values.push(body.cooking_style); }

    if (fields.length === 0) return { status: 'no changes' };

    fields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(1);

    this.db.run(
      `UPDATE user_profile SET ${fields.join(', ')} WHERE id = ?`,
      ...values,
    );

    return { status: 'updated', ...body };
  }
}
