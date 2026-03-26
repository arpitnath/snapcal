import { config } from 'dotenv';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { json } from 'express';
import { AppModule } from './app.module';

// Load .env from project root
config({ path: resolve(__dirname, '..', '..', '.env') });

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(json({ limit: '20mb' }));
  app.enableCors({ origin: ['http://localhost:5173', 'http://localhost:3001'] });
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
