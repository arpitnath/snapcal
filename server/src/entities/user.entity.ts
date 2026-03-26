import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Exclude } from 'class-transformer';

export type UserRole = 'user' | 'coach';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', unique: true })
  @Index()
  email: string;

  @Column({ type: 'varchar' })
  @Exclude()
  password: string;

  @Column({ type: 'varchar', name: 'first_name' })
  firstName: string;

  @Column({ type: 'varchar', name: 'last_name' })
  lastName: string;

  @Column({ type: 'enum', enum: ['user', 'coach'], default: 'user' })
  role: UserRole;

  // Nutrition targets
  @Column({ type: 'int', name: 'daily_calorie_target', default: 2000 })
  dailyCalorieTarget: number;

  @Column({ type: 'int', name: 'protein_target_pct', default: 30 })
  proteinTargetPct: number;

  @Column({ type: 'int', name: 'carbs_target_pct', default: 40 })
  carbsTargetPct: number;

  @Column({ type: 'int', name: 'fat_target_pct', default: 30 })
  fatTargetPct: number;

  // Preferences
  @Column({ type: 'varchar', default: 'north_indian' })
  region: string;

  @Column({ type: 'varchar', name: 'cooking_style', default: 'homemade_moderate_oil' })
  cookingStyle: string;

  // Progress
  @Column({ type: 'decimal', name: 'current_weight', precision: 5, scale: 2, nullable: true })
  currentWeight: number | null;

  @Column({ type: 'int', name: 'streak_count', default: 0 })
  streakCount: number;

  // Refresh token
  @Column({ type: 'varchar', name: 'current_hashed_refresh_token', nullable: true })
  @Exclude()
  currentHashedRefreshToken: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
