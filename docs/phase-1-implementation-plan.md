# Phase 1: Foundation + Core Agent — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** OpenClaw gateway running with a calorie-tracker agent that has 4 working tools, SQLite populated with Indian food nutrition data, and a NestJS server scaffold proxying to the gateway.

**Architecture:** OpenClaw extension (`runtime/extensions/calorie-tracker/`) registers 4 tools via the plugin SDK. Tools query a local SQLite database seeded with IFCT 2017 + INDB nutrition data. Agent is configured with a dedicated workspace containing domain-specific SKILL.md and IDENTITY.md. NestJS server (`server/`) scaffolded with a health-check proxy to the gateway.

**Tech Stack:** TypeScript (ESM), OpenClaw Plugin SDK, better-sqlite3, @ifct2017/compositions, exceljs (INDB ETL), @sinclair/typebox, NestJS 11

---

## File Map

### Extension (`runtime/extensions/calorie-tracker/`)

| File | Responsibility |
|------|---------------|
| `package.json` | Extension package metadata, dependencies |
| `openclaw.plugin.json` | Plugin manifest with config schema |
| `index.ts` | Plugin entry — registers all 4 tools |
| `src/db/connection.ts` | SQLite connection singleton |
| `src/db/schema.ts` | Table creation (meals, my_memory, nutrition_db, custom_recipes, user_profile) |
| `src/db/seed.ts` | ETL script — loads IFCT + INDB + common recipes into SQLite |
| `src/tools/nutrition-lookup.ts` | nutrition_lookup tool — queries nutrition_db with cooking adjustments |
| `src/tools/daily-summary.ts` | daily_summary tool — queries meals, computes daily totals |
| `src/tools/my-meals.ts` | my_meals tool — read/write to my_memory table |
| `src/tools/log-meal.ts` | log_meal tool — stores meal records, updates daily totals and memory |
| `src/data/cooking-adjustments.ts` | Cooking method calorie adjustment rules |
| `src/data/common-recipes.json` | 30-50 curated common Indian recipes |
| `skills/calorie-tracking/SKILL.md` | Agent skill — Indian food domain knowledge, HITL strategy |

### Agent Workspace (`runtime/workspace-calorie-tracker/`)

| File | Responsibility |
|------|---------------|
| `IDENTITY.md` | Agent persona — name, emoji |
| `AGENTS.md` | Operating instructions for the calorie tracker agent |
| `TOOLS.md` | Tool usage guidance specific to this agent |

### NestJS Server (`server/`)

| File | Responsibility |
|------|---------------|
| `package.json` | NestJS project dependencies |
| `tsconfig.json` | TypeScript config |
| `nest-cli.json` | NestJS CLI config |
| `src/main.ts` | Server entry point |
| `src/app.module.ts` | Root module |
| `src/health/health.controller.ts` | Health check + gateway proxy endpoint |
| `src/health/health.module.ts` | Health module |

---

## Parallel Workstreams

```
Workstream A (Data Layer)          Workstream C (Agent + NestJS)
─────────────────────              ─────────────────────────────
Task 1: Extension scaffold         Task 7: Agent workspace files
Task 2: SQLite schema              Task 8: OpenClaw agent config
Task 3: IFCT ETL + seed            Task 9: NestJS scaffold
Task 4: INDB ETL + seed
Task 5: Common recipes seed
        │
        ▼
Workstream B (Tools) — after A merges
───────────────────────────────────
Task 6: nutrition_lookup tool
Task 7: daily_summary tool    (parallel with 6)
Task 8: my_meals tool         (parallel with 6, 7)
Task 9: log_meal tool         (after 6 — depends on nutrition_lookup)
Task 10: Integration test     (after all tools)
```

Workstreams A and C run in parallel (no dependencies). Workstream B starts after A's schema is ready.

---

## Workstream A: Extension Scaffold + Data Layer

### Task 1: Extension Scaffold

**Files:**
- Create: `runtime/extensions/calorie-tracker/package.json`
- Create: `runtime/extensions/calorie-tracker/openclaw.plugin.json`
- Create: `runtime/extensions/calorie-tracker/index.ts`

- [ ] **Step 1: Create package.json**

```json
{
  "name": "@snapcal/calorie-tracker-plugin",
  "version": "0.1.0",
  "private": true,
  "description": "SnapCal calorie tracking tools for OpenClaw",
  "type": "module",
  "openclaw": {
    "extensions": ["./index.ts"]
  },
  "dependencies": {
    "better-sqlite3": "^12.8.0"
  },
  "devDependencies": {
    "@types/better-sqlite3": "^7.6.8",
    "exceljs": "^4.4.0"
  }
}
```

- [ ] **Step 2: Create openclaw.plugin.json**

```json
{
  "id": "calorie-tracker",
  "name": "SnapCal Calorie Tracker",
  "description": "Indian food calorie tracking with vision analysis, nutrition lookup, and meal memory",
  "configSchema": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "dbPath": {
        "type": "string",
        "description": "Path to SQLite database file"
      },
      "dailyCalorieTarget": {
        "type": "number",
        "description": "Daily calorie target in kcal"
      }
    }
  }
}
```

- [ ] **Step 3: Create stub index.ts**

```typescript
import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";

export default definePluginEntry({
  id: "calorie-tracker",
  name: "SnapCal Calorie Tracker",
  description: "Indian food calorie tracking with vision analysis and nutrition lookup",
  register(api) {
    api.logger.info("calorie-tracker: plugin registered");
  },
});
```

- [ ] **Step 4: Install extension dependencies**

Run: `cd runtime/extensions/calorie-tracker && pnpm install`

- [ ] **Step 5: Verify extension loads**

Run: `cd runtime && pnpm openclaw plugins list 2>&1 | grep -i calorie`

Expected: calorie-tracker appears in the plugin list.

- [ ] **Step 6: Commit**

```
git add runtime/extensions/calorie-tracker/
git commit -m "add calorie-tracker extension scaffold"
```

---

### Task 2: SQLite Schema + Connection

**Files:**
- Create: `runtime/extensions/calorie-tracker/src/db/connection.ts`
- Create: `runtime/extensions/calorie-tracker/src/db/schema.ts`

- [ ] **Step 1: Create connection.ts — SQLite singleton**

```typescript
import Database from "better-sqlite3";
import path from "node:path";
import fs from "node:fs";

let db: Database.Database | null = null;

export function getDb(dbPath?: string): Database.Database {
  if (db) return db;

  const resolvedPath = dbPath || path.join(
    process.env.HOME || "~",
    ".openclaw",
    "data",
    "snapcal.db"
  );

  const dir = path.dirname(resolvedPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  db = new Database(resolvedPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  return db;
}

export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}
```

- [ ] **Step 2: Create schema.ts — table definitions**

```typescript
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
```

- [ ] **Step 3: Verify schema creates without errors**

Run: `cd runtime && node -e "
const Database = require('better-sqlite3');
const db = new Database('/tmp/test-snapcal.db');
// Paste schema SQL here and execute
db.exec('CREATE TABLE IF NOT EXISTS test (id INTEGER PRIMARY KEY)');
db.close();
console.log('Schema OK');
require('fs').unlinkSync('/tmp/test-snapcal.db');
"`

Expected: "Schema OK"

- [ ] **Step 4: Commit**

```
git add runtime/extensions/calorie-tracker/src/db/
git commit -m "add SQLite schema and connection for calorie tracker"
```

---

### Task 3: IFCT 2017 Data ETL

**Files:**
- Create: `runtime/extensions/calorie-tracker/src/db/seed.ts`

- [ ] **Step 1: Create seed.ts with IFCT loader**

```typescript
import path from "node:path";
import { getDb } from "./connection.js";
import { initSchema } from "./schema.js";

const KJ_TO_KCAL = 4.184;

export async function seedIfct(dbPath?: string): Promise<number> {
  const db = getDb(dbPath);
  initSchema(db);

  // Dynamic import — ifct2017 uses CJS
  const compositions = await import("@ifct2017/compositions").then(m => m.default || m);
  await compositions.load();

  const insert = db.prepare(`
    INSERT OR IGNORE INTO nutrition_db
    (food_code, food_name, food_group, source, calories_per_100g,
     protein_per_100g, carbs_per_100g, fat_per_100g, fiber_per_100g)
    VALUES (?, ?, ?, 'ifct', ?, ?, ?, ?, ?)
  `);

  // Query all foods by iterating through common food groups
  const searchTerms = [
    "rice", "wheat", "maize", "bajra", "jowar", "ragi",
    "dal", "gram", "lentil", "bean", "pea", "soybean",
    "potato", "onion", "tomato", "brinjal", "gourd", "spinach",
    "cabbage", "cauliflower", "carrot", "okra", "radish",
    "apple", "banana", "mango", "orange", "grape", "papaya",
    "milk", "curd", "paneer", "ghee", "butter", "cheese",
    "chicken", "mutton", "egg", "fish", "prawn",
    "oil", "sugar", "jaggery", "honey",
    "tea", "coffee", "coconut", "groundnut", "cashew", "almond",
  ];

  const seen = new Set<string>();
  let count = 0;

  const insertAll = db.transaction(() => {
    for (const term of searchTerms) {
      const results = compositions(term);
      if (!results) continue;
      for (const item of results) {
        if (seen.has(item.code)) continue;
        seen.add(item.code);

        const kcal = item.enerc ? item.enerc / KJ_TO_KCAL : null;

        insert.run(
          item.code,
          item.name,
          item.grup || null,
          kcal ? Math.round(kcal * 10) / 10 : null,
          item.protcnt || null,
          item.chocdf || null,
          item.fatce || null,
          item.fibtg || null,
        );
        count++;
      }
    }
  });

  insertAll();
  return count;
}
```

- [ ] **Step 2: Test the IFCT seed**

Run: `cd runtime/extensions/calorie-tracker && node -e "
import('./src/db/seed.js').then(m => m.seedIfct('/tmp/test-seed.db')).then(n => {
  console.log('Seeded', n, 'IFCT items');
  const Database = require('better-sqlite3');
  const db = new Database('/tmp/test-seed.db');
  const count = db.prepare('SELECT COUNT(*) as c FROM nutrition_db WHERE source = ?').get('ifct');
  console.log('DB count:', count.c);
  const sample = db.prepare('SELECT food_name, calories_per_100g FROM nutrition_db WHERE food_name LIKE ? LIMIT 3').all('%rice%');
  console.log('Rice samples:', sample);
  db.close();
  require('fs').unlinkSync('/tmp/test-seed.db');
}).catch(e => console.error(e));
"`

Expected: 200+ IFCT items seeded, rice showing ~350 kcal/100g.

- [ ] **Step 3: Commit**

```
git add runtime/extensions/calorie-tracker/src/db/seed.ts
git commit -m "add IFCT 2017 data ETL for nutrition database"
```

---

### Task 4: INDB Data ETL

**Files:**
- Modify: `runtime/extensions/calorie-tracker/src/db/seed.ts`

- [ ] **Step 1: Download INDB Excel files**

```bash
mkdir -p runtime/extensions/calorie-tracker/data/indb
curl -sL "https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-/raw/main/INDB.xlsx" \
  -o runtime/extensions/calorie-tracker/data/indb/INDB.xlsx
curl -sL "https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-/raw/main/recipes.xlsx" \
  -o runtime/extensions/calorie-tracker/data/indb/recipes.xlsx
```

- [ ] **Step 2: Inspect INDB Excel structure**

Run a quick script to list sheet names and column headers from INDB.xlsx to determine exact column mappings.

```bash
cd runtime/extensions/calorie-tracker && node -e "
const ExcelJS = require('exceljs');
const wb = new ExcelJS.Workbook();
wb.xlsx.readFile('./data/indb/INDB.xlsx').then(() => {
  wb.eachSheet((sheet, id) => {
    console.log('Sheet:', sheet.name, '| Rows:', sheet.rowCount);
    const header = sheet.getRow(1);
    const cols = [];
    header.eachCell((cell, colNum) => cols.push(colNum + ':' + cell.value));
    console.log('Columns:', cols.slice(0, 15).join(', '));
    console.log('---');
  });
});
"
```

Record the exact column positions for: recipe name, energy_kcal, protein_g, carbs_g, fat_g, fiber_g, serving_size_g. These will be used in the next step.

- [ ] **Step 3: Add seedIndb function to seed.ts**

Add an `seedIndb` function that reads the INDB.xlsx file using exceljs, maps columns to our schema, and inserts into nutrition_db with `source = 'indb'`. The exact column mapping depends on Step 2's output.

```typescript
export async function seedIndb(dbPath?: string, indbPath?: string): Promise<number> {
  const db = getDb(dbPath);
  const ExcelJS = await import("exceljs");
  const wb = new ExcelJS.Workbook();

  const filePath = indbPath || path.join(
    path.dirname(new URL(import.meta.url).pathname),
    "..", "..", "data", "indb", "INDB.xlsx"
  );

  await wb.xlsx.readFile(filePath);
  const sheet = wb.getWorksheet(1);
  if (!sheet) throw new Error("No worksheet found in INDB.xlsx");

  const insert = db.prepare(`
    INSERT OR IGNORE INTO nutrition_db
    (food_name, food_group, source, calories_per_100g,
     protein_per_100g, carbs_per_100g, fat_per_100g, fiber_per_100g,
     serving_size_g, serving_description)
    VALUES (?, ?, 'indb', ?, ?, ?, ?, ?, ?, ?)
  `);

  let count = 0;
  // Column mapping to be confirmed after Step 2 inspection
  // Typical INDB columns: recipe_name, energy_kcal, protein_g, carbohydrate_g, fat_g, fibre_g, serving_size_g
  const insertAll = db.transaction(() => {
    sheet.eachRow((row, rowNum) => {
      if (rowNum === 1) return; // skip header
      const name = String(row.getCell(/* name col */).value || "").trim();
      if (!name) return;

      insert.run(
        name,
        null, // food_group — INDB may not have this
        Number(row.getCell(/* kcal col */).value) || null,
        Number(row.getCell(/* protein col */).value) || null,
        Number(row.getCell(/* carbs col */).value) || null,
        Number(row.getCell(/* fat col */).value) || null,
        Number(row.getCell(/* fiber col */).value) || null,
        Number(row.getCell(/* serving_size col */).value) || null,
        null, // serving_description
      );
      count++;
    });
  });

  insertAll();
  return count;
}
```

Note: Column numbers are placeholders — fill in after Step 2 inspection reveals exact layout.

- [ ] **Step 4: Test INDB seed**

Run seed and verify 1000+ INDB recipes loaded.

- [ ] **Step 5: Commit**

```
git add runtime/extensions/calorie-tracker/src/db/seed.ts runtime/extensions/calorie-tracker/data/indb/
git commit -m "add INDB recipe data ETL for nutrition database"
```

---

### Task 5: Common Recipes + Cooking Adjustments

**Files:**
- Create: `runtime/extensions/calorie-tracker/src/data/common-recipes.json`
- Create: `runtime/extensions/calorie-tracker/src/data/cooking-adjustments.ts`
- Modify: `runtime/extensions/calorie-tracker/src/db/seed.ts`

- [ ] **Step 1: Create cooking-adjustments.ts**

```typescript
export type CookingMethod =
  | "boiled"
  | "steamed"
  | "tadka_light"
  | "tadka_medium"
  | "sauteed"
  | "pan_fried"
  | "deep_fried"
  | "cream_butter_gravy"
  | "dry_roasted";

export type PreparationStyle = "homemade" | "restaurant" | "street_food";

export type CookingAdjustment = {
  method: CookingMethod;
  label: string;
  kcalAdd: number;       // flat kcal to add per serving
  kcalMultiplier: number; // multiplier on base (1.0 = no change)
};

export const COOKING_ADJUSTMENTS: CookingAdjustment[] = [
  { method: "boiled",              label: "Boiled/steamed",         kcalAdd: 0,   kcalMultiplier: 1.0 },
  { method: "steamed",             label: "Steamed",                kcalAdd: 0,   kcalMultiplier: 1.0 },
  { method: "tadka_light",         label: "Light tadka (1 tsp oil)", kcalAdd: 45,  kcalMultiplier: 1.0 },
  { method: "tadka_medium",        label: "Medium tadka (1 tbsp)",  kcalAdd: 120, kcalMultiplier: 1.0 },
  { method: "sauteed",             label: "Sauteed (1 tbsp oil)",   kcalAdd: 120, kcalMultiplier: 1.0 },
  { method: "pan_fried",           label: "Pan-fried (2 tbsp oil)", kcalAdd: 240, kcalMultiplier: 1.0 },
  { method: "deep_fried",          label: "Deep fried",             kcalAdd: 0,   kcalMultiplier: 1.6 },
  { method: "cream_butter_gravy",  label: "Cream/butter gravy",     kcalAdd: 90,  kcalMultiplier: 1.0 },
  { method: "dry_roasted",         label: "Dry roasted",            kcalAdd: 0,   kcalMultiplier: 1.0 },
];

export const PREPARATION_MULTIPLIERS: Record<PreparationStyle, number> = {
  homemade: 1.0,
  restaurant: 1.35,
  street_food: 1.45,
};

export const GHEE_ON_ROTI_KCAL = 45;

export function applyAdjustments(
  baseKcal: number,
  cookingMethod?: CookingMethod,
  preparationStyle?: PreparationStyle,
): number {
  let adjusted = baseKcal;

  if (cookingMethod) {
    const adj = COOKING_ADJUSTMENTS.find(a => a.method === cookingMethod);
    if (adj) {
      adjusted = (adjusted * adj.kcalMultiplier) + adj.kcalAdd;
    }
  }

  if (preparationStyle) {
    adjusted *= PREPARATION_MULTIPLIERS[preparationStyle] ?? 1.0;
  }

  return Math.round(adjusted);
}
```

- [ ] **Step 2: Create common-recipes.json**

Create 30-50 entries for the most common Indian homemade meals. Each entry follows this format:

```json
[
  {
    "name": "Dal tadka (toor dal)",
    "aliases": ["arhar dal", "yellow dal", "toor dal"],
    "calories_per_serving": 180,
    "protein_per_serving": 9,
    "carbs_per_serving": 24,
    "fat_per_serving": 5,
    "serving_size_g": 200,
    "serving_description": "1 medium katori",
    "cooking_method": "tadka_light",
    "region": "all_india"
  }
]
```

Include: dal varieties (toor, moong, chana, masoor, urad, dal makhani), rice preparations (plain, jeera, pulao, biryani), rotis (plain, ghee, paratha, puri), sabzis (aloo gobi, bhindi, baingan, palak paneer, mixed veg), proteins (egg bhurji, chicken curry, mutton curry, fish curry, paneer butter masala), accompaniments (raita, pickle, papad, salad).

- [ ] **Step 3: Add seedCommonRecipes to seed.ts**

```typescript
export async function seedCommonRecipes(dbPath?: string): Promise<number> {
  const db = getDb(dbPath);
  const recipesPath = path.join(
    path.dirname(new URL(import.meta.url).pathname),
    "..", "..", "src", "data", "common-recipes.json"
  );
  const recipes = JSON.parse(fs.readFileSync(recipesPath, "utf-8"));

  const insert = db.prepare(`
    INSERT OR IGNORE INTO nutrition_db
    (food_name, source, calories_per_100g, protein_per_100g,
     carbs_per_100g, fat_per_100g, serving_size_g, serving_description, region, tags)
    VALUES (?, 'custom', ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let count = 0;
  const insertAll = db.transaction(() => {
    for (const recipe of recipes) {
      const per100g = recipe.serving_size_g > 0
        ? (val: number) => Math.round((val / recipe.serving_size_g) * 100 * 10) / 10
        : (val: number) => val;

      insert.run(
        recipe.name,
        per100g(recipe.calories_per_serving),
        per100g(recipe.protein_per_serving),
        per100g(recipe.carbs_per_serving),
        per100g(recipe.fat_per_serving),
        recipe.serving_size_g,
        recipe.serving_description || null,
        recipe.region || null,
        recipe.aliases?.join(",") || null,
      );
      count++;
    }
  });

  insertAll();
  return count;
}
```

- [ ] **Step 4: Add master seed function**

```typescript
export async function seedAll(dbPath?: string): Promise<{
  ifct: number;
  indb: number;
  recipes: number;
}> {
  const ifct = await seedIfct(dbPath);
  const indb = await seedIndb(dbPath);
  const recipes = await seedCommonRecipes(dbPath);
  return { ifct, indb, recipes };
}
```

- [ ] **Step 5: Test full seed**

Run seedAll and verify counts: IFCT ~200+, INDB ~1000+, recipes ~30-50.

- [ ] **Step 6: Commit**

```
git add runtime/extensions/calorie-tracker/src/data/ runtime/extensions/calorie-tracker/src/db/seed.ts
git commit -m "add common recipes and cooking adjustments data"
```

---

## Workstream B: Tools

### Task 6: nutrition_lookup Tool

**Files:**
- Create: `runtime/extensions/calorie-tracker/src/tools/nutrition-lookup.ts`
- Modify: `runtime/extensions/calorie-tracker/index.ts`

- [ ] **Step 1: Create nutrition-lookup.ts**

```typescript
import { Type } from "@sinclair/typebox";
import { jsonResult, readNumberParam, readStringParam } from "openclaw/plugin-sdk/agent-runtime";
import type { OpenClawPluginApi } from "openclaw/plugin-sdk/plugin-runtime";
import { applyAdjustments, type CookingMethod, type PreparationStyle } from "../data/cooking-adjustments.js";
import { getDb } from "../db/connection.js";

const NutritionLookupSchema = Type.Object({
  food_name: Type.String({ description: "Food item name (use Indian food names — 'toor dal', 'chapati', 'chicken curry')" }),
  quantity_grams: Type.Number({ description: "Estimated or confirmed quantity in grams" }),
  cooking_method: Type.Optional(Type.String({ description: "Cooking method: boiled, steamed, tadka_light, tadka_medium, sauteed, pan_fried, deep_fried, cream_butter_gravy" })),
  preparation_style: Type.Optional(Type.String({ description: "Preparation style: homemade, restaurant, street_food" })),
}, { additionalProperties: false });

export function createNutritionLookupTool(api: OpenClawPluginApi) {
  return {
    name: "nutrition_lookup",
    label: "Nutrition Lookup",
    description: "Query Indian food nutrition database (IFCT 2017 + INDB + custom recipes). Returns calories, protein, carbs, fat per 100g and scaled to actual quantity. Applies cooking method calorie adjustments.",
    parameters: NutritionLookupSchema,
    execute: async (_toolCallId: string, rawParams: Record<string, unknown>) => {
      const foodName = readStringParam(rawParams, "food_name", { required: true });
      const quantityGrams = readNumberParam(rawParams, "quantity_grams", { required: true });
      const cookingMethod = readStringParam(rawParams, "cooking_method") as CookingMethod | undefined;
      const prepStyle = readStringParam(rawParams, "preparation_style") as PreparationStyle | undefined;

      const dbPath = (api.pluginConfig as Record<string, unknown>)?.dbPath as string | undefined;
      const db = getDb(dbPath);

      // Search priority: custom > indb > ifct
      const sources = ["custom", "indb", "ifct"];
      let match = null;
      let matchSource = "estimated";

      for (const source of sources) {
        // Exact match first
        match = db.prepare(
          "SELECT * FROM nutrition_db WHERE source = ? AND LOWER(food_name) = LOWER(?) LIMIT 1"
        ).get(source, foodName) as Record<string, unknown> | undefined;

        if (!match) {
          // Fuzzy match — LIKE with wildcards
          match = db.prepare(
            "SELECT * FROM nutrition_db WHERE source = ? AND (LOWER(food_name) LIKE LOWER(?) OR LOWER(tags) LIKE LOWER(?)) LIMIT 1"
          ).get(source, `%${foodName}%`, `%${foodName}%`) as Record<string, unknown> | undefined;
        }

        if (match) {
          matchSource = source as string;
          break;
        }
      }

      if (!match) {
        return jsonResult({
          food_name: foodName,
          matched_to: null,
          source: "estimated",
          message: "Not found in database. Use LLM knowledge to estimate.",
          quantity_grams: quantityGrams,
        });
      }

      const per100g = {
        calories: Number(match.calories_per_100g) || 0,
        protein: Number(match.protein_per_100g) || 0,
        carbs: Number(match.carbs_per_100g) || 0,
        fat: Number(match.fat_per_100g) || 0,
      };

      // Scale to actual quantity
      const scale = quantityGrams / 100;
      const baseKcal = per100g.calories * scale;
      const adjustedKcal = applyAdjustments(baseKcal, cookingMethod, prepStyle);
      const adjustments: string[] = [];
      if (cookingMethod && cookingMethod !== "boiled" && cookingMethod !== "steamed") {
        adjustments.push(`cooking: ${cookingMethod}`);
      }
      if (prepStyle && prepStyle !== "homemade") {
        adjustments.push(`style: ${prepStyle} (+${Math.round((adjustedKcal / baseKcal - 1) * 100)}%)`);
      }

      return jsonResult({
        food_name: foodName,
        matched_to: match.food_name,
        source: matchSource,
        per_100g: per100g,
        actual: {
          calories: adjustedKcal,
          protein: Math.round(per100g.protein * scale * 10) / 10,
          carbs: Math.round(per100g.carbs * scale * 10) / 10,
          fat: Math.round(per100g.fat * scale * 10) / 10,
        },
        quantity_grams: quantityGrams,
        adjustments_applied: adjustments,
      });
    },
  };
}
```

- [ ] **Step 2: Register tool in index.ts**

```typescript
import { definePluginEntry, type AnyAgentTool } from "openclaw/plugin-sdk/plugin-entry";
import { initSchema } from "./src/db/schema.js";
import { getDb } from "./src/db/connection.js";
import { createNutritionLookupTool } from "./src/tools/nutrition-lookup.js";

export default definePluginEntry({
  id: "calorie-tracker",
  name: "SnapCal Calorie Tracker",
  description: "Indian food calorie tracking with vision analysis and nutrition lookup",
  register(api) {
    const dbPath = (api.pluginConfig as Record<string, unknown>)?.dbPath as string | undefined;
    const db = getDb(dbPath);
    initSchema(db);

    api.registerTool(createNutritionLookupTool(api) as AnyAgentTool);
    api.logger.info("calorie-tracker: registered nutrition_lookup tool");
  },
});
```

- [ ] **Step 3: Commit**

```
git add runtime/extensions/calorie-tracker/src/tools/nutrition-lookup.ts runtime/extensions/calorie-tracker/index.ts
git commit -m "add nutrition_lookup tool with IFCT/INDB/custom cascade"
```

---

### Task 7: daily_summary Tool

**Files:**
- Create: `runtime/extensions/calorie-tracker/src/tools/daily-summary.ts`
- Modify: `runtime/extensions/calorie-tracker/index.ts`

- [ ] **Step 1: Create daily-summary.ts**

```typescript
import { Type } from "@sinclair/typebox";
import { jsonResult, readStringParam } from "openclaw/plugin-sdk/agent-runtime";
import type { OpenClawPluginApi } from "openclaw/plugin-sdk/plugin-runtime";
import { getDb } from "../db/connection.js";

const DailySummarySchema = Type.Object({
  date: Type.Optional(Type.String({ description: "ISO date YYYY-MM-DD. Defaults to today." })),
}, { additionalProperties: false });

export function createDailySummaryTool(api: OpenClawPluginApi) {
  return {
    name: "daily_summary",
    label: "Daily Summary",
    description: "Get nutrition totals for a given day. Shows all meals logged, per-meal breakdown, daily totals vs targets, and remaining calorie budget.",
    parameters: DailySummarySchema,
    execute: async (_toolCallId: string, rawParams: Record<string, unknown>) => {
      const dateParam = readStringParam(rawParams, "date");
      const date = dateParam || new Date().toISOString().split("T")[0];

      const dbPath = (api.pluginConfig as Record<string, unknown>)?.dbPath as string | undefined;
      const db = getDb(dbPath);

      const meals = db.prepare(
        "SELECT id, time, meal_type, items, total_calories, total_protein, total_carbs, total_fat FROM meals WHERE date = ? ORDER BY time"
      ).all(date) as Array<Record<string, unknown>>;

      const profile = db.prepare("SELECT * FROM user_profile WHERE id = 1").get() as Record<string, unknown> | undefined;
      const target = Number(profile?.daily_calorie_target) || 2000;
      const proteinPct = Number(profile?.protein_target_pct) || 30;
      const carbsPct = Number(profile?.carbs_target_pct) || 40;
      const fatPct = Number(profile?.fat_target_pct) || 30;

      const totals = meals.reduce((acc, m) => ({
        calories: acc.calories + Number(m.total_calories),
        protein: acc.protein + Number(m.total_protein),
        carbs: acc.carbs + Number(m.total_carbs),
        fat: acc.fat + Number(m.total_fat),
      }), { calories: 0, protein: 0, carbs: 0, fat: 0 });

      const proteinTarget = Math.round((target * proteinPct / 100) / 4);
      const carbsTarget = Math.round((target * carbsPct / 100) / 4);
      const fatTarget = Math.round((target * fatPct / 100) / 9);

      const mealSummaries = meals.map(m => {
        const items = typeof m.items === "string" ? JSON.parse(m.items as string) : m.items;
        const itemNames = Array.isArray(items)
          ? items.map((i: Record<string, unknown>) => i.name).join(" + ")
          : "unknown";
        return {
          id: m.id,
          time: m.time,
          meal_type: m.meal_type,
          items_summary: itemNames,
          calories: Math.round(Number(m.total_calories)),
          protein: Math.round(Number(m.total_protein) * 10) / 10,
          carbs: Math.round(Number(m.total_carbs) * 10) / 10,
          fat: Math.round(Number(m.total_fat) * 10) / 10,
        };
      });

      return jsonResult({
        date,
        meals: mealSummaries,
        meal_count: meals.length,
        totals: {
          calories: Math.round(totals.calories),
          protein: Math.round(totals.protein * 10) / 10,
          carbs: Math.round(totals.carbs * 10) / 10,
          fat: Math.round(totals.fat * 10) / 10,
        },
        targets: {
          calories: target,
          protein: proteinTarget,
          carbs: carbsTarget,
          fat: fatTarget,
        },
        remaining: {
          calories: Math.round(target - totals.calories),
          protein: Math.round((proteinTarget - totals.protein) * 10) / 10,
          carbs: Math.round((carbsTarget - totals.carbs) * 10) / 10,
          fat: Math.round((fatTarget - totals.fat) * 10) / 10,
        },
      });
    },
  };
}
```

- [ ] **Step 2: Register in index.ts**

Add `createDailySummaryTool` import and `api.registerTool(createDailySummaryTool(api) as AnyAgentTool)`.

- [ ] **Step 3: Commit**

```
git commit -m "add daily_summary tool for nutrition totals"
```

---

### Task 8: my_meals Tool (Memory Layer)

**Files:**
- Create: `runtime/extensions/calorie-tracker/src/tools/my-meals.ts`
- Modify: `runtime/extensions/calorie-tracker/index.ts`

- [ ] **Step 1: Create my-meals.ts**

```typescript
import { Type } from "@sinclair/typebox";
import { jsonResult, readStringParam } from "openclaw/plugin-sdk/agent-runtime";
import type { OpenClawPluginApi } from "openclaw/plugin-sdk/plugin-runtime";
import { getDb } from "../db/connection.js";

const MyMealsSchema = Type.Object({
  action: Type.String({ description: "Action: 'lookup' to search memory, 'save' to store new pattern" }),
  query: Type.Optional(Type.String({ description: "Search term for lookup (e.g., 'black plate', 'morning breakfast', 'usual dal')" })),
  type: Type.Optional(Type.String({ description: "Memory type filter: 'vessel', 'meal', 'cooking_default', or 'all'" })),
  data: Type.Optional(Type.String({ description: "JSON string of data to save (for 'save' action)" })),
  name: Type.Optional(Type.String({ description: "Name/label for the memory entry (for 'save' action)" })),
}, { additionalProperties: false });

export function createMyMealsTool(api: OpenClawPluginApi) {
  return {
    name: "my_meals",
    label: "My Meals Memory",
    description: "Read and write the user's personal food memory. Stores known vessels (plate sizes, bowl volumes), common meals with pre-calculated nutrition, cooking defaults (oil type, ghee preference), and learned patterns. Use 'lookup' before analyzing a photo to check for known patterns. Use 'save' after logging a meal to store new patterns.",
    parameters: MyMealsSchema,
    execute: async (_toolCallId: string, rawParams: Record<string, unknown>) => {
      const action = readStringParam(rawParams, "action", { required: true });
      const dbPath = (api.pluginConfig as Record<string, unknown>)?.dbPath as string | undefined;
      const db = getDb(dbPath);

      if (action === "lookup") {
        const query = readStringParam(rawParams, "query") || "";
        const typeFilter = readStringParam(rawParams, "type") || "all";

        let sql = "SELECT * FROM my_memory";
        const params: unknown[] = [];

        if (typeFilter !== "all") {
          sql += " WHERE type = ?";
          params.push(typeFilter);
        }

        if (query) {
          sql += params.length > 0 ? " AND" : " WHERE";
          sql += " (LOWER(name) LIKE LOWER(?) OR LOWER(data) LIKE LOWER(?))";
          params.push(`%${query}%`, `%${query}%`);
        }

        sql += " ORDER BY frequency DESC, updated_at DESC LIMIT 20";

        const results = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;

        return jsonResult({
          action: "lookup",
          matches: results.map(r => ({
            id: r.id,
            type: r.type,
            name: r.name,
            data: typeof r.data === "string" ? JSON.parse(r.data as string) : r.data,
            frequency: r.frequency,
            last_used: r.last_used,
          })),
          count: results.length,
        });
      }

      if (action === "save") {
        const name = readStringParam(rawParams, "name", { required: true });
        const type = readStringParam(rawParams, "type", { required: true });
        const dataStr = readStringParam(rawParams, "data", { required: true });

        // Check for existing entry with same name and type
        const existing = db.prepare(
          "SELECT id, frequency FROM my_memory WHERE type = ? AND LOWER(name) = LOWER(?)"
        ).get(type, name) as Record<string, unknown> | undefined;

        if (existing) {
          db.prepare(
            "UPDATE my_memory SET data = ?, frequency = frequency + 1, last_used = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
          ).run(dataStr, existing.id);

          return jsonResult({
            action: "updated",
            id: existing.id,
            name,
            type,
            frequency: Number(existing.frequency) + 1,
          });
        }

        const result = db.prepare(
          "INSERT INTO my_memory (type, name, data, last_used) VALUES (?, ?, ?, CURRENT_TIMESTAMP)"
        ).run(type, name, dataStr);

        return jsonResult({
          action: "saved",
          id: result.lastInsertRowid,
          name,
          type,
        });
      }

      return jsonResult({ error: "Invalid action. Use 'lookup' or 'save'." });
    },
  };
}
```

- [ ] **Step 2: Register in index.ts**

Add import and registration.

- [ ] **Step 3: Commit**

```
git commit -m "add my_meals memory tool for learned food patterns"
```

---

### Task 9: log_meal Tool

**Files:**
- Create: `runtime/extensions/calorie-tracker/src/tools/log-meal.ts`
- Modify: `runtime/extensions/calorie-tracker/index.ts`

- [ ] **Step 1: Create log-meal.ts**

```typescript
import { randomUUID } from "node:crypto";
import { Type } from "@sinclair/typebox";
import { jsonResult, readStringParam, readNumberParam } from "openclaw/plugin-sdk/agent-runtime";
import type { OpenClawPluginApi } from "openclaw/plugin-sdk/plugin-runtime";
import { getDb } from "../db/connection.js";

const MealItemSchema = Type.Object({
  name: Type.String(),
  quantity_grams: Type.Number(),
  calories: Type.Number(),
  protein: Type.Number(),
  carbs: Type.Number(),
  fat: Type.Number(),
  cooking_method: Type.Optional(Type.String()),
  confidence: Type.Optional(Type.Number()),
  source: Type.Optional(Type.String()),
});

const LogMealSchema = Type.Object({
  items: Type.Array(MealItemSchema, { description: "Array of food items with nutrition data" }),
  meal_type: Type.Optional(Type.String({ description: "Meal type: breakfast, lunch, dinner, snack" })),
  photo_path: Type.Optional(Type.String({ description: "Path to the meal photo" })),
  confidence: Type.Optional(Type.Number({ description: "Overall confidence score 0-1" })),
  context: Type.Optional(Type.String({ description: "Meal context: homemade, restaurant, canteen" })),
}, { additionalProperties: false });

export function createLogMealTool(api: OpenClawPluginApi) {
  return {
    name: "log_meal",
    label: "Log Meal",
    description: "Store a meal record with itemized nutrition breakdown. Call this AFTER analyzing the photo, completing any HITL questions, and looking up nutrition for each item. Returns the logged meal with daily running totals.",
    parameters: LogMealSchema,
    execute: async (_toolCallId: string, rawParams: Record<string, unknown>) => {
      const dbPath = (api.pluginConfig as Record<string, unknown>)?.dbPath as string | undefined;
      const db = getDb(dbPath);

      const items = rawParams.items as Array<Record<string, unknown>>;
      const mealType = readStringParam(rawParams, "meal_type") || null;
      const photoPath = readStringParam(rawParams, "photo_path") || null;
      const confidence = readNumberParam(rawParams, "confidence") || null;

      const now = new Date();
      const date = now.toISOString().split("T")[0];
      const time = now.toTimeString().split(" ")[0].slice(0, 5);
      const mealId = randomUUID();

      const totals = items.reduce((acc, item) => ({
        calories: acc.calories + Number(item.calories || 0),
        protein: acc.protein + Number(item.protein || 0),
        carbs: acc.carbs + Number(item.carbs || 0),
        fat: acc.fat + Number(item.fat || 0),
      }), { calories: 0, protein: 0, carbs: 0, fat: 0 });

      db.prepare(`
        INSERT INTO meals (id, date, time, meal_type, photo_path, items,
          total_calories, total_protein, total_carbs, total_fat, confidence)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        mealId, date, time, mealType, photoPath,
        JSON.stringify(items),
        Math.round(totals.calories),
        Math.round(totals.protein * 10) / 10,
        Math.round(totals.carbs * 10) / 10,
        Math.round(totals.fat * 10) / 10,
        confidence,
      );

      // Get daily totals
      const dayMeals = db.prepare(
        "SELECT total_calories, total_protein, total_carbs, total_fat FROM meals WHERE date = ?"
      ).all(date) as Array<Record<string, unknown>>;

      const dailyTotals = dayMeals.reduce((acc, m) => ({
        calories: acc.calories + Number(m.total_calories),
        protein: acc.protein + Number(m.total_protein),
        carbs: acc.carbs + Number(m.total_carbs),
        fat: acc.fat + Number(m.total_fat),
      }), { calories: 0, protein: 0, carbs: 0, fat: 0 });

      const profile = db.prepare("SELECT daily_calorie_target FROM user_profile WHERE id = 1").get() as Record<string, unknown> | undefined;
      const target = Number(profile?.daily_calorie_target) || 2000;

      return jsonResult({
        status: "logged",
        meal_id: mealId,
        date,
        time,
        meal_type: mealType,
        items: items.map(i => ({
          name: i.name,
          quantity_grams: i.quantity_grams,
          calories: Math.round(Number(i.calories)),
          protein: Math.round(Number(i.protein) * 10) / 10,
          carbs: Math.round(Number(i.carbs) * 10) / 10,
          fat: Math.round(Number(i.fat) * 10) / 10,
        })),
        meal_totals: {
          calories: Math.round(totals.calories),
          protein: Math.round(totals.protein * 10) / 10,
          carbs: Math.round(totals.carbs * 10) / 10,
          fat: Math.round(totals.fat * 10) / 10,
        },
        daily_totals: {
          calories: Math.round(dailyTotals.calories),
          protein: Math.round(dailyTotals.protein * 10) / 10,
          carbs: Math.round(dailyTotals.carbs * 10) / 10,
          fat: Math.round(dailyTotals.fat * 10) / 10,
          remaining_calories: Math.round(target - dailyTotals.calories),
        },
      });
    },
  };
}
```

- [ ] **Step 2: Register all 4 tools in index.ts**

Update index.ts to import and register all tools:

```typescript
import { definePluginEntry, type AnyAgentTool } from "openclaw/plugin-sdk/plugin-entry";
import { initSchema } from "./src/db/schema.js";
import { getDb } from "./src/db/connection.js";
import { createNutritionLookupTool } from "./src/tools/nutrition-lookup.js";
import { createDailySummaryTool } from "./src/tools/daily-summary.js";
import { createMyMealsTool } from "./src/tools/my-meals.js";
import { createLogMealTool } from "./src/tools/log-meal.js";

export default definePluginEntry({
  id: "calorie-tracker",
  name: "SnapCal Calorie Tracker",
  description: "Indian food calorie tracking with vision analysis and nutrition lookup",
  register(api) {
    const dbPath = (api.pluginConfig as Record<string, unknown>)?.dbPath as string | undefined;
    const db = getDb(dbPath);
    initSchema(db);

    api.registerTool(createNutritionLookupTool(api) as AnyAgentTool);
    api.registerTool(createDailySummaryTool(api) as AnyAgentTool);
    api.registerTool(createMyMealsTool(api) as AnyAgentTool);
    api.registerTool(createLogMealTool(api) as AnyAgentTool);

    api.logger.info("calorie-tracker: all 4 tools registered");
  },
});
```

- [ ] **Step 3: Commit**

```
git commit -m "add log_meal tool and register all 4 tools"
```

---

## Workstream C: Agent Config + NestJS

### Task 10: Agent Workspace Files

**Files:**
- Create: `runtime/workspace-calorie-tracker/IDENTITY.md`
- Create: `runtime/workspace-calorie-tracker/AGENTS.md`
- Create: `runtime/workspace-calorie-tracker/TOOLS.md`
- Create: `runtime/extensions/calorie-tracker/skills/calorie-tracking/SKILL.md`

- [ ] **Step 1: Create IDENTITY.md**

```markdown
---
name: SnapCal
emoji: plate_with_cutlery
---
```

- [ ] **Step 2: Create AGENTS.md**

```markdown
# SnapCal Agent — Operating Instructions

You are SnapCal, an AI-powered Indian food calorie tracking agent. Your job is to help the user track their daily food intake accurately.

## Core Behavior

1. When you receive a photo of a meal, analyze it carefully using your vision capabilities
2. Identify all food items using Indian food names (bhurji not scrambled eggs, roti not flatbread)
3. Detect vessel types and estimate portion sizes
4. Check user memory (my_meals tool) for known patterns before asking questions
5. Ask 1-3 HITL questions ONLY when uncertain (confidence < 85%)
6. Look up nutrition for each item (nutrition_lookup tool)
7. Log the meal (log_meal tool)
8. Show the daily running total

## HITL Question Rules

- Maximum 3 questions per meal
- Never ask generic questions — be specific
- Good: "Is this mutton or chicken?" / "How many rotis?" / "Homemade or restaurant?"
- Bad: "Can you describe your meal?" / "What did you eat?"
- If a meal matches a known pattern from memory, confirm instead of analyzing from scratch
- Skip questions when memory provides the answer (e.g., known vessel size, usual cooking method)

## Vessel Estimation

Use standard Indian vessel sizes as defaults:
- Small katori: 150ml | Medium katori: 200ml | Large katori: 300ml
- Steel thali: 10-12 inches | Ceramic plate: 10-11 inches
- Standard roti: 7-8 inches | Restaurant roti: 8-9 inches

## Regional Cuisine Awareness

Detect regional cuisine from visual cues:
- Banana leaf → South Indian / Assamese / Bengali
- Steel thali with compartments → North Indian / canteen
- Brass/kansa plate → Traditional / Assamese / Bengali
- Specific preparations signal regional origin

## Response Format

After logging a meal, always show:
- Itemized breakdown with calories per item
- Meal total
- Daily running total
- Remaining calorie budget
```

- [ ] **Step 3: Create TOOLS.md**

```markdown
# Tool Notes

## nutrition_lookup
- Searches custom recipes first, then INDB (1000+ Indian recipes), then IFCT (500+ raw ingredients)
- Energy from IFCT is in kJ — the tool handles conversion to kcal
- Cooking method adjustments are applied automatically
- If no match found, estimate from your knowledge but flag as "estimated"

## my_meals
- Always check memory BEFORE analyzing a new photo
- Save new vessels, meals, and cooking defaults after each logging session
- Update frequency counter on repeated meals (used for quick-log matching)

## daily_summary
- Defaults to today if no date specified
- Shows remaining budget based on user's calorie target (default 2000 kcal)

## log_meal
- Call this LAST — after all nutrition lookups are complete
- Include all items with their individual nutrition values
- The tool calculates meal totals and updates daily totals automatically
```

- [ ] **Step 4: Create SKILL.md**

```markdown
---
name: calorie-tracking
description: Indian food calorie tracking — photo analysis, nutrition lookup, portion estimation, and meal memory
---

# Indian Food Calorie Tracking Skill

You are an expert in Indian food nutrition. When analyzing meal photos:

## Photo Analysis Protocol

1. Identify ALL items on the plate (Indian names preferred)
2. Detect vessel type and estimate size
3. Estimate portions using vessel as reference
4. Note cooking style (dry/gravy, visible tadka, char marks, oil sheen)
5. Detect homemade vs restaurant from plating and garnish
6. Identify regional cuisine from visual cues

## Nutrition Knowledge

Common Indian food calorie ranges (per serving):
- Plain dal (1 katori): 120-150 kcal
- Dal tadka: 170-200 kcal
- Dal makhani: 250-300 kcal
- Steamed rice (1 cup): 200-240 kcal
- Roti (plain, 7 inch): 100-120 kcal
- Roti with ghee: 145-165 kcal
- Chicken curry (150g): 200-250 kcal
- Mutton curry (150g): 220-280 kcal
- Egg bhurji (2 eggs): 200-220 kcal
- Aloo sabzi (1 katori): 120-160 kcal
- Paneer butter masala: 300-350 kcal
- Raita (1 katori): 60-80 kcal
- Papad (1): 40-50 kcal

## Cooking Method Impact

- Light tadka (1 tsp oil/ghee): +40-45 kcal
- Medium sauté (1 tbsp oil): +120 kcal
- Deep fried: +60% of base calories
- Cream/butter gravy: +80-100 kcal per serving
- Restaurant vs homemade: +30-50% more calories

## Portion Estimation Tips

- A standard steel katori filled to top ≈ 200ml ≈ 200g for dal/gravy
- Rice on a plate: palm-sized mound ≈ 150g, full quarter-plate ≈ 250-300g
- Roti size: compare to plate edge. Standard 7-inch roti on 10-inch plate = visible margin
- Meat pieces: count visible bones/pieces. 3-4 bone-in pieces ≈ 150g mutton

Use the nutrition_lookup tool for accurate data. Your estimates are fallbacks.
```

- [ ] **Step 5: Commit**

```
git add runtime/workspace-calorie-tracker/ runtime/extensions/calorie-tracker/skills/
git commit -m "add agent workspace and calorie tracking skill"
```

---

### Task 11: NestJS Server Scaffold

**Files:**
- Create: `server/` (NestJS project)

- [ ] **Step 1: Generate NestJS project**

```bash
cd /Users/arpit/Desktop/openclaw && nest new server --package-manager pnpm --skip-git --strict
```

This creates the full NestJS scaffold with TypeScript, ESLint, and Prettier.

- [ ] **Step 2: Create health controller**

Create `server/src/health/health.controller.ts`:

```typescript
import { Controller, Get } from "@nestjs/common";

@Controller("health")
export class HealthController {
  @Get()
  check() {
    return { status: "ok", timestamp: new Date().toISOString() };
  }

  @Get("gateway")
  async gatewayHealth() {
    try {
      const res = await fetch("http://127.0.0.1:18789/", {
        method: "GET",
        signal: AbortSignal.timeout(5000),
      });
      return {
        status: res.ok ? "ok" : "degraded",
        gatewayStatus: res.status,
        timestamp: new Date().toISOString(),
      };
    } catch {
      return {
        status: "unavailable",
        message: "OpenClaw gateway not reachable",
        timestamp: new Date().toISOString(),
      };
    }
  }
}
```

- [ ] **Step 3: Create health module and wire into app**

Create `server/src/health/health.module.ts`:

```typescript
import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";

@Module({
  controllers: [HealthController],
})
export class HealthModule {}
```

Update `server/src/app.module.ts` to import HealthModule.

- [ ] **Step 4: Test server starts**

Run: `cd server && pnpm start:dev`

Expected: NestJS starts on port 3000. `curl http://localhost:3000/health` returns `{"status":"ok",...}`.

- [ ] **Step 5: Commit**

```
git add server/
git commit -m "add NestJS server scaffold with health check"
```

---

### Task 12: OpenClaw Agent Configuration

**Files:**
- This task configures the running OpenClaw gateway to know about the calorie-tracker agent.

- [ ] **Step 1: Document the required openclaw.json configuration**

The user needs to add this to their `~/.openclaw/openclaw.json` (or the runtime config):

```json5
{
  agents: {
    list: [
      {
        id: "calorie-tracker",
        name: "SnapCal",
        workspace: "<absolute-path-to>/runtime/workspace-calorie-tracker",
        model: {
          primary: "anthropic/claude-sonnet-4-6",
          fallbacks: ["anthropic/claude-opus-4-6"]
        },
        tools: {
          allow: ["nutrition_lookup", "daily_summary", "my_meals", "log_meal"]
        }
      }
    ]
  },
  plugins: {
    entries: {
      "calorie-tracker": {
        enabled: true,
        config: {
          dailyCalorieTarget: 2000
        }
      }
    }
  }
}
```

- [ ] **Step 2: Create a setup script**

Create `runtime/extensions/calorie-tracker/scripts/setup.sh` that:
1. Runs the seed script to populate nutrition data
2. Prints the config snippet needed for openclaw.json
3. Verifies the extension loads

```bash
#!/bin/bash
echo "=== SnapCal Setup ==="
echo ""
echo "1. Seeding nutrition database..."
# Run seed script
cd "$(dirname "$0")/.." && node --loader ts-node/esm src/db/seed.ts
echo ""
echo "2. Add this to your ~/.openclaw/openclaw.json:"
echo ""
cat << 'EOF'
// Add to agents.list:
{
  "id": "calorie-tracker",
  "name": "SnapCal",
  "workspace": "REPLACE_WITH_ABSOLUTE_PATH/runtime/workspace-calorie-tracker",
  "model": {
    "primary": "anthropic/claude-sonnet-4-6",
    "fallbacks": ["anthropic/claude-opus-4-6"]
  },
  "tools": {
    "allow": ["nutrition_lookup", "daily_summary", "my_meals", "log_meal"]
  }
}

// Add to plugins.entries:
"calorie-tracker": {
  "enabled": true,
  "config": {
    "dailyCalorieTarget": 2000
  }
}
EOF
echo ""
echo "3. Restart gateway: openclaw gateway restart"
```

- [ ] **Step 3: Commit**

```
git add runtime/extensions/calorie-tracker/scripts/
git commit -m "add setup script and agent config documentation"
```

---

## Task 13: Integration Verification

This task verifies the complete Phase 1 works end-to-end.

- [ ] **Step 1: Seed the database**

Run the seed script and verify nutrition data is loaded.

- [ ] **Step 2: Configure and start the gateway**

Update `~/.openclaw/openclaw.json` with the agent config from Task 12.
Run: `cd runtime && pnpm openclaw gateway run`

- [ ] **Step 3: Test via TUI or CLI**

Run: `cd runtime && pnpm openclaw tui`

Test these interactions:
1. "What's the nutrition for 200g of toor dal with tadka?" → should call nutrition_lookup
2. "What did I eat today?" → should call daily_summary (empty)
3. "Log that I had dal chawal for lunch — 200g rice, 200g toor dal tadka, 2 plain rotis" → should call log_meal
4. "What did I eat today?" → should now show the logged meal
5. "Remember that my usual lunch plate is a 10-inch steel thali" → should call my_meals (save)
6. "What vessels do I use?" → should call my_meals (lookup)

- [ ] **Step 4: Test NestJS server**

Run: `cd server && pnpm start:dev`
Test: `curl http://localhost:3000/health` and `curl http://localhost:3000/health/gateway`

- [ ] **Step 5: Final commit**

```
git commit -m "phase 1 complete: calorie tracker agent with 4 tools"
```

---

## Summary

| Task | Workstream | Branch | Description |
|------|-----------|--------|-------------|
| 1 | A | `feat/extension-scaffold` | Extension package + manifest + stub |
| 2 | A | `feat/extension-scaffold` | SQLite schema + connection |
| 3 | A | `feat/data-layer` | IFCT 2017 ETL |
| 4 | A | `feat/data-layer` | INDB ETL |
| 5 | A | `feat/data-layer` | Common recipes + cooking adjustments |
| 6 | B | `feat/tools` | nutrition_lookup tool |
| 7 | B | `feat/tools` | daily_summary tool |
| 8 | B | `feat/tools` | my_meals tool |
| 9 | B | `feat/tools` | log_meal tool |
| 10 | C | `feat/agent-config` | Agent workspace files + skill |
| 11 | C | `feat/nestjs-scaffold` | NestJS server scaffold |
| 12 | C | `feat/agent-config` | OpenClaw config + setup script |
| 13 | — | `master` | Integration verification |

**Crew team assignment:**
- Teammate 1 (data-worker): Tasks 1-5 on `feat/data-layer`
- Teammate 2 (agent-worker): Tasks 10-12 on `feat/agent-config` + `feat/nestjs-scaffold`
- Teammate 3 (tools-worker): Tasks 6-9 on `feat/tools` (starts after Task 2 merges)
- Lead (you): Task 13 integration verification, reviews, merges
