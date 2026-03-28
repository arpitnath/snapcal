import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserMemory } from '../../entities/memory.entity.js';
import { argStr, type SnapCalTool } from './tool.interface.js';

@Injectable()
export class MyMealsTool implements SnapCalTool {
  readonly name = 'my_meals';
  readonly description =
    "Read and write the user's personal food memory. Stores known vessels, common meals, cooking defaults, and learned patterns. Use 'lookup' to check patterns before analyzing. Use 'save' after logging to store new patterns.";
  readonly parameters = {
    type: 'object' as const,
    properties: {
      action: {
        type: 'string',
        description:
          "Action: 'lookup' to search memory, 'save' to store new pattern",
      },
      query: { type: 'string', description: 'Search term for lookup' },
      type: {
        type: 'string',
        description:
          "Memory type: 'vessel', 'meal', 'cooking_default', or 'all'",
      },
      name: {
        type: 'string',
        description: "Name/label for the memory entry (for 'save' action)",
      },
      data: {
        type: 'string',
        description: "JSON string of data to save (for 'save' action)",
      },
    },
    required: ['action'] as string[],
  };

  constructor(
    @InjectRepository(UserMemory)
    private memoryRepo: Repository<UserMemory>,
  ) {}

  async execute(
    userId: string,
    args: Record<string, unknown>,
  ): Promise<string> {
    const action = argStr(args.action);

    if (action === 'lookup') {
      const query = argStr(args.query) || null;
      const typeFilter = argStr(args.type, 'all');

      const qb = this.memoryRepo
        .createQueryBuilder('m')
        .where('m.user_id = :userId', { userId });

      if (typeFilter !== 'all')
        qb.andWhere('m.type = :type', { type: typeFilter });
      if (query) {
        qb.andWhere(
          '(LOWER(m.name) LIKE LOWER(:q) OR CAST(m.data AS TEXT) LIKE LOWER(:q))',
          { q: `%${query}%` },
        );
      }
      qb.orderBy('m.frequency', 'DESC')
        .addOrderBy('m.updated_at', 'DESC')
        .limit(20);

      const results = await qb.getMany();
      return JSON.stringify({
        action: 'lookup',
        matches: results.map((r) => ({
          id: r.id,
          type: r.type,
          name: r.name,
          data: r.data,
          frequency: r.frequency,
          last_used: r.lastUsed,
        })),
        count: results.length,
      });
    }

    if (action === 'save') {
      const name = argStr(args.name);
      const type = argStr(args.type);
      const rawData = argStr(args.data, '{}');
      const data = JSON.parse(rawData) as Record<string, unknown>;

      const existing = await this.memoryRepo.findOne({
        where: { userId, type, name },
      });

      if (existing) {
        existing.data = data;
        existing.frequency += 1;
        existing.lastUsed = new Date();
        const saved = await this.memoryRepo.save(existing);
        return JSON.stringify({
          action: 'updated',
          id: saved.id,
          name,
          type,
          frequency: saved.frequency,
        });
      }

      const entity = this.memoryRepo.create({
        userId,
        type,
        name,
        data,
        lastUsed: new Date(),
      });
      const saved = await this.memoryRepo.save(entity);
      return JSON.stringify({ action: 'saved', id: saved.id, name, type });
    }

    return JSON.stringify({ error: "Invalid action. Use 'lookup' or 'save'." });
  }
}
