import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity.js';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
  ) {}

  async findById(id: string): Promise<User> {
    const user = await this.usersRepository.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async updateProfile(
    userId: string,
    updates: Partial<{
      firstName: string;
      lastName: string;
      dailyCalorieTarget: number;
      proteinTargetPct: number;
      carbsTargetPct: number;
      fatTargetPct: number;
      region: string;
      cookingStyle: string;
      currentWeight: number;
    }>,
  ) {
    await this.usersRepository.update(userId, updates);
    return this.findById(userId);
  }
}
