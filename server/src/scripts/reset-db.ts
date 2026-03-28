/**
 * Reset meals and memory data, keep users and nutrition items.
 * Run: cd server && npx ts-node -T src/scripts/reset-db.ts
 */
import { config } from 'dotenv';
import { resolve } from 'node:path';
import { DataSource } from 'typeorm';

config({ path: resolve(__dirname, '..', '..', '..', '.env') });

async function main() {
  const ds = new DataSource({
    type: 'postgres',
    host: process.env.POSTGRES_HOST || 'localhost',
    port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
    username: process.env.POSTGRES_USER || process.env.USER || 'arpit',
    password: process.env.POSTGRES_PASSWORD || '',
    database: process.env.POSTGRES_DB || 'snapcal',
  });

  await ds.initialize();

  const meals = await ds.query('DELETE FROM meals');
  const memory = await ds.query('DELETE FROM user_memory');

  console.log(`Deleted meals: ${meals[1]} rows`);
  console.log(`Deleted memory: ${memory[1]} rows`);
  console.log('Users and nutrition data preserved.');

  await ds.destroy();
}

main().catch((err) => {
  console.error('Reset failed:', err);
  process.exit(1);
});
