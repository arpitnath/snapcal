import type Database from "better-sqlite3";

export function initSchema(db: Database.Database): void {
  db.exec(`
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

    CREATE TABLE IF NOT EXISTS nutrition_db (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      food_code TEXT,
      food_name TEXT NOT NULL,
      food_name_hindi TEXT,
      food_group TEXT,
      source TEXT NOT NULL,
      calories_per_100g REAL,
      protein_per_100g REAL,
      carbs_per_100g REAL,
      fat_per_100g REAL,
      fiber_per_100g REAL,
      serving_size_g REAL,
      serving_description TEXT,
      region TEXT,
      tags TEXT
    );

    CREATE TABLE IF NOT EXISTS custom_recipes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      ingredients JSON NOT NULL,
      total_calories REAL,
      total_protein REAL,
      total_carbs REAL,
      total_fat REAL,
      serves INTEGER DEFAULT 1,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_meals_date ON meals(date);
    CREATE INDEX IF NOT EXISTS idx_nutrition_name ON nutrition_db(food_name);
    CREATE INDEX IF NOT EXISTS idx_nutrition_source ON nutrition_db(source);
    CREATE INDEX IF NOT EXISTS idx_memory_type ON my_memory(type);

    INSERT OR IGNORE INTO user_profile (id) VALUES (1);
  `);
}
