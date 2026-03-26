import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import * as path from 'node:path';
import { Meal } from '../entities/meal.entity.js';
import { UserMemory } from '../entities/memory.entity.js';
import { NutritionItem } from '../entities/nutrition-item.entity.js';
import { User } from '../entities/user.entity.js';

const runtimeDir = path.resolve(__dirname, '..', '..', '..', 'runtime', 'dist');

export type ServerMessage =
  | { type: 'text_delta'; content: string }
  | { type: 'thinking'; status: string }
  | { type: 'tool_use'; name: string; status: 'started' | 'completed' }
  | { type: 'text_done'; content: string }
  | { type: 'error'; message: string };

@Injectable()
export class AgentService implements OnModuleInit {
  private readonly logger = new Logger(AgentService.name);
  private agentModule: any = null;

  constructor(
    private dataSource: DataSource,
    @InjectRepository(Meal) private mealsRepo: Repository<Meal>,
    @InjectRepository(UserMemory) private memoryRepo: Repository<UserMemory>,
    @InjectRepository(NutritionItem) private nutritionRepo: Repository<NutritionItem>,
    @InjectRepository(User) private usersRepo: Repository<User>,
  ) {}

  async onModuleInit() {
    try {
      this.agentModule = await import(path.join(runtimeDir, 'agent.js'));
      this.logger.log('SnapCal cortex runtime loaded');
    } catch (error) {
      this.logger.error(`Failed to load runtime: ${error}`);
    }
  }

  buildDbAdapter(userId: string) {
    return {
      // Nutrition lookup — shared table, no userId filter
      nutritionQuery: async (source: string, foodName: string) => {
        const exact = await this.nutritionRepo
          .createQueryBuilder('n')
          .where('n.source = :source', { source })
          .andWhere('LOWER(n.food_name) = LOWER(:foodName)', { foodName })
          .getOne();
        if (exact) return exact;

        return this.nutritionRepo
          .createQueryBuilder('n')
          .where('n.source = :source', { source })
          .andWhere('(LOWER(n.food_name) LIKE LOWER(:pattern) OR LOWER(n.tags) LIKE LOWER(:pattern))', {
            pattern: `%${foodName}%`,
          })
          .getOne();
      },

      // Log meal — scoped to userId
      insertMeal: async (meal: Partial<Meal>) => {
        const entity = this.mealsRepo.create({ ...meal, userId });
        return this.mealsRepo.save(entity);
      },

      // Query meals — scoped to userId
      getMealsByDate: async (date: string) => {
        return this.mealsRepo.find({
          where: { userId, date },
          order: { time: 'ASC' },
        });
      },

      // Get user profile/targets
      getUserProfile: async () => {
        return this.usersRepo.findOne({ where: { id: userId } });
      },

      // Memory lookup — scoped to userId
      memoryLookup: async (type: string | null, query: string | null) => {
        const qb = this.memoryRepo.createQueryBuilder('m').where('m.user_id = :userId', { userId });
        if (type && type !== 'all') qb.andWhere('m.type = :type', { type });
        if (query) {
          qb.andWhere('(LOWER(m.name) LIKE LOWER(:q) OR CAST(m.data AS TEXT) LIKE LOWER(:q))', {
            q: `%${query}%`,
          });
        }
        qb.orderBy('m.frequency', 'DESC').addOrderBy('m.updated_at', 'DESC').limit(20);
        return qb.getMany();
      },

      // Memory save — scoped to userId
      memorySave: async (type: string, name: string, data: Record<string, unknown>) => {
        const existing = await this.memoryRepo.findOne({
          where: { userId, type, name },
        });
        if (existing) {
          existing.data = data;
          existing.frequency += 1;
          existing.lastUsed = new Date();
          return this.memoryRepo.save(existing);
        }
        const entity = this.memoryRepo.create({
          userId,
          type,
          name,
          data,
          lastUsed: new Date(),
        });
        return this.memoryRepo.save(entity);
      },
    };
  }

  async analyzePhotoStreaming(
    photoBase64: string,
    userId: string,
    emit: (event: ServerMessage) => void,
  ): Promise<void> {
    if (!this.agentModule) {
      emit({ type: 'error', message: 'Runtime not initialized' });
      return;
    }

    const startTime = Date.now();
    emit({ type: 'thinking', status: 'Analyzing your meal...' });

    try {
      const dbAdapter = this.buildDbAdapter(userId);
      const { response } = await this.agentModule.runAnalysis(photoBase64, {
        dbAdapter,
        onEvent: (event: any) => {
          switch (event.type) {
            case 'text_delta':
              emit({ type: 'text_delta', content: event.text });
              break;
            case 'tool_call':
              emit({ type: 'tool_use', name: event.name, status: 'started' });
              break;
            case 'tool_result':
              emit({ type: 'tool_use', name: event.name, status: 'completed' });
              break;
            case 'synthesis_start':
              emit({ type: 'thinking', status: 'Preparing summary...' });
              break;
            case 'status':
              emit({ type: 'thinking', status: event.message });
              break;
          }
        },
      });

      const durationMs = Date.now() - startTime;
      this.logger.log(`Analysis complete in ${durationMs}ms`);
      emit({ type: 'text_done', content: response });
    } catch (error) {
      this.logger.error(`Analysis failed: ${error}`);
      emit({
        type: 'error',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async sendMessageStreaming(
    message: string,
    userId: string,
    emit: (event: ServerMessage) => void,
  ): Promise<void> {
    if (!this.agentModule) {
      emit({ type: 'error', message: 'Runtime not initialized' });
      return;
    }

    emit({ type: 'thinking', status: 'Processing...' });

    try {
      const dbAdapter = this.buildDbAdapter(userId);
      const { response } = await this.agentModule.sendMessage(message, {
        dbAdapter,
        onEvent: (event: any) => {
          switch (event.type) {
            case 'text_delta':
              emit({ type: 'text_delta', content: event.text });
              break;
            case 'tool_call':
              emit({ type: 'tool_use', name: event.name, status: 'started' });
              break;
            case 'tool_result':
              emit({ type: 'tool_use', name: event.name, status: 'completed' });
              break;
            case 'synthesis_start':
              emit({ type: 'thinking', status: 'Preparing summary...' });
              break;
          }
        },
      });

      emit({ type: 'text_done', content: response });
    } catch (error) {
      emit({
        type: 'error',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  // REST fallback methods
  async analyzePhotoBlocking(photoBase64: string, userId: string): Promise<{ text: string }> {
    if (!this.agentModule) throw new Error('Runtime not initialized');
    const dbAdapter = this.buildDbAdapter(userId);
    const { response } = await this.agentModule.runAnalysis(photoBase64, { dbAdapter });
    return { text: response };
  }

  async sendMessageBlocking(message: string, userId: string): Promise<{ text: string }> {
    if (!this.agentModule) throw new Error('Runtime not initialized');
    const dbAdapter = this.buildDbAdapter(userId);
    const { response } = await this.agentModule.sendMessage(message, { dbAdapter });
    return { text: response };
  }
}
