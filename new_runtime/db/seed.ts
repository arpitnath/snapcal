import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getDb, closeDb } from "./connection.js";
import { initSchema } from "./schema.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const KJ_TO_KCAL = 4.184;

export async function seedIfct(dbPath?: string): Promise<number> {
  const db = getDb(dbPath);
  initSchema(db);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const compositions = await import("@ifct2017/compositions").then((m: any) => m.default || m);
  await compositions.load();

  const insert = db.prepare(`
    INSERT OR IGNORE INTO nutrition_db
    (food_code, food_name, food_group, source, calories_per_100g,
     protein_per_100g, carbs_per_100g, fat_per_100g, fiber_per_100g)
    VALUES (?, ?, ?, 'ifct', ?, ?, ?, ?, ?)
  `);

  const searchTerms = [
    "rice", "wheat", "maize", "bajra", "jowar", "ragi", "oat",
    "dal", "gram", "lentil", "bean", "pea", "soybean", "moong", "urad", "masoor", "toor",
    "potato", "onion", "tomato", "brinjal", "gourd", "spinach", "palak", "methi",
    "cabbage", "cauliflower", "carrot", "okra", "radish", "pumpkin", "capsicum",
    "apple", "banana", "mango", "orange", "grape", "papaya", "guava", "pomegranate",
    "milk", "curd", "paneer", "ghee", "butter", "cheese", "cream",
    "chicken", "mutton", "goat", "egg", "fish", "prawn", "pork",
    "oil", "mustard oil", "coconut oil", "sunflower",
    "sugar", "jaggery", "honey",
    "tea", "coffee", "coconut", "groundnut", "cashew", "almond", "walnut",
    "bread", "biscuit", "noodle", "maida",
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

export async function seedIndb(dbPath?: string, indbPath?: string): Promise<number> {
  const db = getDb(dbPath);

  const ExcelJS = await import("exceljs");
  const wb = new ExcelJS.default.Workbook();

  const filePath =
    indbPath || path.join(__dirname, "..", "..", "data", "indb", "INDB.xlsx");

  await wb.xlsx.readFile(filePath);
  const sheet = wb.getWorksheet("Nutrient Data") || wb.getWorksheet(1);
  if (!sheet) throw new Error("No worksheet found in INDB.xlsx");

  const insert = db.prepare(`
    INSERT OR IGNORE INTO nutrition_db
    (food_code, food_name, source, calories_per_100g,
     protein_per_100g, carbs_per_100g, fat_per_100g, fiber_per_100g,
     serving_size_g, serving_description)
    VALUES (?, ?, 'indb', ?, ?, ?, ?, ?, ?, ?)
  `);

  let count = 0;
  // Columns: 1=food_code, 2=food_name, 5=energy_kcal, 6=carb_g, 7=protein_g, 8=fat_g, 10=fibre_g, 43=servings_unit
  const insertAll = db.transaction(() => {
    sheet.eachRow((row, rowNum) => {
      if (rowNum === 1) return;
      const name = String(row.getCell(2).value || "").trim();
      if (!name) return;

      insert.run(
        String(row.getCell(1).value || ""),
        name,
        Number(row.getCell(5).value) || null, // energy_kcal per 100g
        Number(row.getCell(7).value) || null, // protein_g
        Number(row.getCell(6).value) || null, // carb_g
        Number(row.getCell(8).value) || null, // fat_g
        Number(row.getCell(10).value) || null, // fibre_g
        null, // serving_size_g — not directly in per-100g sheet
        String(row.getCell(43).value || "") || null, // servings_unit
      );
      count++;
    });
  });

  insertAll();
  return count;
}

export async function seedCommonRecipes(dbPath?: string): Promise<number> {
  const db = getDb(dbPath);

  const recipesPath = path.join(__dirname, "..", "data", "common-recipes.json");
  const recipes = JSON.parse(fs.readFileSync(recipesPath, "utf-8")) as Array<{
    name: string;
    aliases?: string[];
    calories_per_serving: number;
    protein_per_serving: number;
    carbs_per_serving: number;
    fat_per_serving: number;
    serving_size_g: number;
    serving_description?: string;
    region?: string;
  }>;

  const insert = db.prepare(`
    INSERT OR IGNORE INTO nutrition_db
    (food_name, source, calories_per_100g, protein_per_100g,
     carbs_per_100g, fat_per_100g, serving_size_g, serving_description, region, tags)
    VALUES (?, 'custom', ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let count = 0;
  const insertAll = db.transaction(() => {
    for (const recipe of recipes) {
      const scale =
        recipe.serving_size_g > 0 ? 100 / recipe.serving_size_g : 1;

      insert.run(
        recipe.name,
        Math.round(recipe.calories_per_serving * scale * 10) / 10,
        Math.round(recipe.protein_per_serving * scale * 10) / 10,
        Math.round(recipe.carbs_per_serving * scale * 10) / 10,
        Math.round(recipe.fat_per_serving * scale * 10) / 10,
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

export async function seedAll(dbPath?: string): Promise<{
  ifct: number;
  indb: number;
  recipes: number;
}> {
  const db = getDb(dbPath);
  initSchema(db);

  const ifct = await seedIfct(dbPath);
  const indb = await seedIndb(dbPath);
  const recipes = await seedCommonRecipes(dbPath);
  return { ifct, indb, recipes };
}

// Run directly: node --loader ts-node/esm src/db/seed.ts
if (process.argv[1] && process.argv[1].includes("seed")) {
  const dbPath = process.argv[2] || undefined;
  seedAll(dbPath)
    .then((result) => {
      console.log("Seed complete:", result);
      closeDb();
    })
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exit(1);
    });
}
