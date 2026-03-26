import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DbModule } from './db/db.module';
import { HealthModule } from './health/health.module';
import { MealsModule } from './meals/meals.module';
import { AnalysisModule } from './analysis/analysis.module';
import { SummaryModule } from './summary/summary.module';
import { ProfileModule } from './profile/profile.module';

@Module({
  imports: [
    DbModule,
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
