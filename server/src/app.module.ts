import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { getDatabaseConfig } from './config/database.config.js';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';
import { HealthModule } from './health/health.module.js';
import { MealsModule } from './meals/meals.module.js';
import { AnalysisModule } from './analysis/analysis.module.js';
import { SummaryModule } from './summary/summary.module.js';
import { ProfileModule } from './profile/profile.module.js';
import { QueueModule } from './queue/queue.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../.env'],
    }),
    TypeOrmModule.forRoot(getDatabaseConfig()),
    QueueModule,
    AuthModule,
    UsersModule,
    HealthModule,
    MealsModule,
    AnalysisModule,
    SummaryModule,
    ProfileModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
