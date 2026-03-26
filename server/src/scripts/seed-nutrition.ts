/**
 * Seed nutrition data from IFCT + INDB + custom recipes into PostgreSQL.
 * Run: npx ts-node -T src/scripts/seed-nutrition.ts
 */
import { config } from 'dotenv';
import { resolve } from 'node:path';
import { DataSource } from 'typeorm';
import { NutritionItem } from '../entities/nutrition-item.entity';
import * as fs from 'node:fs';
import * as path from 'node:path';

config({ path: resolve(__dirname, '..', '..', '..', '.env') });

const KJ_TO_KCAL = 4.184;

async function createDataSource() {
  const ds = new DataSource({
    type: 'postgres',
    host: process.env.POSTGRES_HOST || 'localhost',
    port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
    username: process.env.POSTGRES_USER || process.env.USER || 'arpit',
    password: process.env.POSTGRES_PASSWORD || '',
    database: process.env.POSTGRES_DB || 'snapcal',
    entities: [NutritionItem],
    synchronize: true,
  });
  await ds.initialize();
  return ds;
}

async function seedIfct(repo: any): Promise<number> {
  const compositions = await import('@ifct2017/compositions').then((m: any) => m.default || m);
  await compositions.load();

  const searchTerms = [
    'rice', 'wheat', 'maize', 'bajra', 'jowar', 'ragi', 'oat',
    'dal', 'gram', 'lentil', 'bean', 'pea', 'soybean', 'moong', 'urad', 'masoor', 'toor',
    'potato', 'onion', 'tomato', 'brinjal', 'gourd', 'spinach', 'palak', 'methi',
    'cabbage', 'cauliflower', 'carrot', 'okra', 'radish', 'pumpkin', 'capsicum',
    'apple', 'banana', 'mango', 'orange', 'grape', 'papaya', 'guava', 'pomegranate',
    'milk', 'curd', 'paneer', 'ghee', 'butter', 'cheese', 'cream',
    'chicken', 'mutton', 'goat', 'egg', 'fish', 'prawn', 'pork',
    'oil', 'mustard oil', 'coconut oil', 'sunflower',
    'sugar', 'jaggery', 'honey',
    'tea', 'coffee', 'coconut', 'groundnut', 'cashew', 'almond', 'walnut',
    'bread', 'biscuit', 'noodle', 'maida',
  ];

  const seen = new Set<string>();
  const items: Partial<NutritionItem>[] = [];

  for (const term of searchTerms) {
    const results = compositions(term);
    if (!results) continue;
    for (const item of results) {
      if (seen.has(item.code)) continue;
      seen.add(item.code);

      const kcal = item.enerc ? item.enerc / KJ_TO_KCAL : null;
      items.push({
        foodCode: item.code,
        foodName: item.name,
        foodGroup: item.grup || null,
        source: 'ifct',
        caloriesPer100g: kcal ? Math.round(kcal * 10) / 10 : null,
        proteinPer100g: item.protcnt || null,
        carbsPer100g: item.chocdf || null,
        fatPer100g: item.fatce || null,
        fiberPer100g: item.fibtg || null,
      });
    }
  }

  // Batch insert, skip duplicates
  for (const item of items) {
    const existing = await repo.findOne({ where: { foodName: item.foodName, source: 'ifct' } });
    if (!existing) await repo.save(repo.create(item));
  }
  return items.length;
}

async function seedIndb(repo: any): Promise<number> {
  const ExcelJS = await import('exceljs');
  const wb = new ExcelJS.default.Workbook();
  const filePath = resolve(__dirname, '..', '..', '..', 'runtime', 'data', 'indb', 'INDB.xlsx');

  if (!fs.existsSync(filePath)) {
    console.log('INDB.xlsx not found, skipping');
    return 0;
  }

  await wb.xlsx.readFile(filePath);
  const sheet = wb.getWorksheet('Nutrient Data') || wb.getWorksheet(1);
  if (!sheet) throw new Error('No worksheet found');

  const items: Partial<NutritionItem>[] = [];
  sheet.eachRow((row, rowNum) => {
    if (rowNum === 1) return;
    const name = String(row.getCell(2).value || '').trim();
    if (!name) return;

    items.push({
      foodCode: String(row.getCell(1).value || ''),
      foodName: name,
      source: 'indb',
      caloriesPer100g: Number(row.getCell(5).value) || null,
      proteinPer100g: Number(row.getCell(7).value) || null,
      carbsPer100g: Number(row.getCell(6).value) || null,
      fatPer100g: Number(row.getCell(8).value) || null,
      fiberPer100g: Number(row.getCell(10).value) || null,
      servingDescription: String(row.getCell(43).value || '') || null,
    });
  });

  for (const item of items) {
    const existing = await repo.findOne({ where: { foodName: item.foodName, source: 'indb' } });
    if (!existing) await repo.save(repo.create(item));
  }
  return items.length;
}

async function seedRecipes(repo: any): Promise<number> {
  const recipesPath = resolve(__dirname, '..', '..', '..', 'runtime', 'data', 'common-recipes.json');
  if (!fs.existsSync(recipesPath)) {
    console.log('common-recipes.json not found, skipping');
    return 0;
  }

  const recipes = JSON.parse(fs.readFileSync(recipesPath, 'utf-8')) as Array<{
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

  let count = 0;
  for (const recipe of recipes) {
    const existing = await repo.findOne({ where: { foodName: recipe.name, source: 'custom' } });
    if (existing) continue;

    const scale = recipe.serving_size_g > 0 ? 100 / recipe.serving_size_g : 1;
    await repo.save(repo.create({
      foodName: recipe.name,
      source: 'custom',
      caloriesPer100g: Math.round(recipe.calories_per_serving * scale * 10) / 10,
      proteinPer100g: Math.round(recipe.protein_per_serving * scale * 10) / 10,
      carbsPer100g: Math.round(recipe.carbs_per_serving * scale * 10) / 10,
      fatPer100g: Math.round(recipe.fat_per_serving * scale * 10) / 10,
      servingSizeG: recipe.serving_size_g,
      servingDescription: recipe.serving_description || null,
      region: recipe.region || null,
      tags: recipe.aliases?.join(',') || null,
    }));
    count++;
  }
  return count;
}

async function main() {
  console.log('Connecting to PostgreSQL...');
  const ds = await createDataSource();
  const repo = ds.getRepository(NutritionItem);

  console.log('Seeding IFCT 2017...');
  const ifctCount = await seedIfct(repo);
  console.log(`  IFCT: ${ifctCount} items processed`);

  console.log('Seeding INDB...');
  const indbCount = await seedIndb(repo);
  console.log(`  INDB: ${indbCount} items processed`);

  console.log('Seeding custom recipes...');
  const recipeCount = await seedRecipes(repo);
  console.log(`  Recipes: ${recipeCount} items inserted`);

  const total = await repo.count();
  console.log(`\nTotal nutrition items in database: ${total}`);

  await ds.destroy();
  console.log('Done!');
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
