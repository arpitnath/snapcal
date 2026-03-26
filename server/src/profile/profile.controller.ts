import { Controller, Get, Put, Body, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../decorators/user.decorator.js';
import { User } from '../entities/user.entity.js';
import { UsersService } from '../users/users.service.js';
import { UpdateProfileDto } from '../users/dto/update-profile.dto.js';

@Controller('api/profile')
@UseGuards(JwtAuthGuard)
export class ProfileController {
  constructor(private usersService: UsersService) {}

  @Get()
  async get(@CurrentUser() user: User) {
    const full = await this.usersService.findById(user.id);
    const { password, currentHashedRefreshToken, ...profile } = full;
    return profile;
  }

  @Put()
  async update(@CurrentUser() user: User, @Body() dto: UpdateProfileDto) {
    const updated = await this.usersService.updateProfile(user.id, dto);
    const { password, currentHashedRefreshToken, ...profile } = updated;
    return { status: 'updated', ...profile };
  }
}
