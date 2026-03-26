import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
} from 'typeorm';

@Entity('nutrition_items')
export class NutritionItem {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', name: 'food_code', nullable: true })
  foodCode: string | null;

  @Column({ type: 'varchar', name: 'food_name' })
  @Index()
  foodName: string;

  @Column({ type: 'varchar', name: 'food_name_hindi', nullable: true })
  foodNameHindi: string | null;

  @Column({ type: 'varchar', name: 'food_group', nullable: true })
  foodGroup: string | null;

  @Column({ type: 'varchar' })
  @Index()
  source: string;

  @Column({ type: 'decimal', name: 'calories_per_100g', precision: 8, scale: 2, nullable: true })
  caloriesPer100g: number | null;

  @Column({ type: 'decimal', name: 'protein_per_100g', precision: 8, scale: 2, nullable: true })
  proteinPer100g: number | null;

  @Column({ type: 'decimal', name: 'carbs_per_100g', precision: 8, scale: 2, nullable: true })
  carbsPer100g: number | null;

  @Column({ type: 'decimal', name: 'fat_per_100g', precision: 8, scale: 2, nullable: true })
  fatPer100g: number | null;

  @Column({ type: 'decimal', name: 'fiber_per_100g', precision: 8, scale: 2, nullable: true })
  fiberPer100g: number | null;

  @Column({ type: 'decimal', name: 'serving_size_g', precision: 8, scale: 2, nullable: true })
  servingSizeG: number | null;

  @Column({ type: 'varchar', name: 'serving_description', nullable: true })
  servingDescription: string | null;

  @Column({ type: 'varchar', nullable: true })
  region: string | null;

  @Column({ type: 'text', nullable: true })
  tags: string | null;
}
