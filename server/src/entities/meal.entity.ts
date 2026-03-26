import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from './user.entity.js';

@Entity('meals')
@Index(['userId', 'date'])
export class Meal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'date' })
  date: string;

  @Column({ type: 'varchar', length: 5 })
  time: string;

  @Column({ type: 'varchar', name: 'meal_type', nullable: true })
  mealType: string | null;

  @Column({ type: 'varchar', name: 'photo_path', nullable: true })
  photoPath: string | null;

  @Column({ type: 'jsonb' })
  items: Record<string, unknown>[];

  @Column({ type: 'decimal', name: 'total_calories', precision: 8, scale: 2 })
  totalCalories: number;

  @Column({ type: 'decimal', name: 'total_protein', precision: 8, scale: 2 })
  totalProtein: number;

  @Column({ type: 'decimal', name: 'total_carbs', precision: 8, scale: 2 })
  totalCarbs: number;

  @Column({ type: 'decimal', name: 'total_fat', precision: 8, scale: 2 })
  totalFat: number;

  @Column({ type: 'decimal', nullable: true })
  confidence: number | null;

  @Column({ type: 'int', name: 'hitl_questions_asked', default: 0 })
  hitlQuestionsAsked: number;

  @Column({ type: 'jsonb', name: 'analysis_raw', nullable: true })
  analysisRaw: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
