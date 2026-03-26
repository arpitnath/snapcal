import { getDb, closeDb } from "./db/connection.js";

const db = getDb();

console.log("Resetting SnapCal data...");

const mealCount = (db.prepare("SELECT COUNT(*) as c FROM meals").get() as any).c;
const memoryCount = (db.prepare("SELECT COUNT(*) as c FROM my_memory").get() as any).c;

db.prepare("DELETE FROM meals").run();
db.prepare("DELETE FROM my_memory").run();

console.log(`Deleted ${mealCount} meals and ${memoryCount} memory entries`);
console.log("Nutrition database and profile preserved");

closeDb();
