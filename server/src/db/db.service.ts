import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Database from 'better-sqlite3';
import * as fs from 'node:fs';
import * as path from 'node:path';

@Injectable()
export class DbService implements OnModuleDestroy {
  private db: Database.Database;

  constructor() {
    const dbPath =
      process.env.SNAPCAL_DB_PATH ||
      path.join(process.env.HOME || '~', '.openclaw', 'data', 'snapcal.db');

    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS user_profile (
        id INTEGER PRIMARY KEY DEFAULT 1,
        name TEXT,
        daily_calorie_target INTEGER DEFAULT 2000,
        protein_target_pct INTEGER DEFAULT 30,
        carbs_target_pct INTEGER DEFAULT 40,
        fat_target_pct INTEGER DEFAULT 30,
        region TEXT DEFAULT 'north_indian',
        cooking_style TEXT DEFAULT 'homemade_moderate_oil',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS meals (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        time TEXT NOT NULL,
        meal_type TEXT,
        photo_path TEXT,
        items JSON NOT NULL,
        total_calories REAL NOT NULL,
        total_protein REAL NOT NULL,
        total_carbs REAL NOT NULL,
        total_fat REAL NOT NULL,
        confidence REAL,
        hitl_questions_asked INTEGER DEFAULT 0,
        analysis_raw JSON,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS my_memory (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        name TEXT NOT NULL,
        data JSON NOT NULL,
        frequency INTEGER DEFAULT 1,
        last_used DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_meals_date ON meals(date);
      CREATE INDEX IF NOT EXISTS idx_memory_type ON my_memory(type);
      INSERT OR IGNORE INTO user_profile (id) VALUES (1);
    `);
  }

  query<T = unknown>(sql: string, ...params: unknown[]): T[] {
    return this.db.prepare(sql).all(...params) as T[];
  }

  get<T = unknown>(sql: string, ...params: unknown[]): T | undefined {
    return this.db.prepare(sql).get(...params) as T | undefined;
  }

  run(sql: string, ...params: unknown[]) {
    return this.db.prepare(sql).run(...params);
  }

  onModuleDestroy() {
    this.db.close();
  }
}
