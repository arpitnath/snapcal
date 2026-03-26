import { TypeOrmModuleOptions } from '@nestjs/typeorm';

export function getDatabaseConfig(): TypeOrmModuleOptions {
  return {
    type: 'postgres',
    host: process.env.POSTGRES_HOST || 'localhost',
    port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
    username: process.env.POSTGRES_USER || process.env.USER || 'arpit',
    password: process.env.POSTGRES_PASSWORD || '',
    database: process.env.POSTGRES_DB || 'snapcal',
    entities: [__dirname + '/../entities/*.entity.{ts,js}'],
    synchronize: true, // Dev only — switch to migrations before deploy
    logging: process.env.NODE_ENV === 'development',
  };
}
