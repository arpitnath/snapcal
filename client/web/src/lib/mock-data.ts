import type { AnalysisResult, DailySummary, Meal, UserProfile, WeekSummary } from "./types";

export const mockProfile: UserProfile = {
  name: "Arpit",
  daily_calorie_target: 2000,
  protein_target_pct: 30,
  carbs_target_pct: 40,
  fat_target_pct: 30,
  region: "north_indian",
  cooking_style: "homemade_moderate_oil",
};

const today = new Date().toISOString().split("T")[0];

export const mockMeals: Meal[] = [
  {
    id: "m1",
    date: today,
    time: "08:30",
    meal_type: "breakfast",
    items: [
      { name: "Egg bhurji", quantity_grams: 150, calories: 220, protein: 14, carbs: 3, fat: 16, confidence: 0.95 },
      { name: "White bread", quantity_grams: 60, calories: 160, protein: 6, carbs: 28, fat: 2, confidence: 0.98 },
      { name: "Chai", quantity_grams: 200, calories: 90, protein: 2, carbs: 12, fat: 3, confidence: 0.9 },
    ],
    total_calories: 470,
    total_protein: 22,
    total_carbs: 43,
    total_fat: 21,
    confidence: 0.94,
    photo_path: null,
  },
  {
    id: "m2",
    date: today,
    time: "13:15",
    meal_type: "lunch",
    items: [
      { name: "Dal tadka", quantity_grams: 200, calories: 180, protein: 9, carbs: 24, fat: 5, confidence: 0.92 },
      { name: "Steamed rice", quantity_grams: 250, calories: 328, protein: 6, carbs: 72, fat: 0.8, confidence: 0.95 },
      { name: "Aloo sabzi", quantity_grams: 150, calories: 140, protein: 2, carbs: 20, fat: 6, confidence: 0.88 },
      { name: "Roti (plain)", quantity_grams: 70, calories: 220, protein: 6, carbs: 44, fat: 2, confidence: 0.93 },
    ],
    total_calories: 868,
    total_protein: 23,
    total_carbs: 160,
    total_fat: 13.8,
    confidence: 0.92,
    photo_path: null,
  },
];

export const mockSummary: DailySummary = {
  date: today,
  meals: mockMeals.map((m) => ({
    id: m.id,
    time: m.time,
    meal_type: m.meal_type || "meal",
    items_summary: m.items.map((i) => i.name).join(" + "),
    calories: m.total_calories,
    protein: m.total_protein,
    carbs: m.total_carbs,
    fat: m.total_fat,
  })),
  meal_count: mockMeals.length,
  totals: { calories: 1338, protein: 45, carbs: 203, fat: 34.8 },
  targets: { calories: 2000, protein: 150, carbs: 200, fat: 67 },
  remaining: { calories: 662, protein: 105, carbs: -3, fat: 32.2 },
};

export const mockWeekSummary: WeekSummary = {
  days: Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return {
      date: d.toISOString().split("T")[0],
      calories: 1400 + Math.floor(Math.random() * 800),
      protein: 40 + Math.floor(Math.random() * 30),
      carbs: 150 + Math.floor(Math.random() * 100),
      fat: 30 + Math.floor(Math.random() * 30),
      meal_count: 2 + Math.floor(Math.random() * 2),
    };
  }),
};

export const mockAnalysis: AnalysisResult = {
  items: [
    { name: "Dal tadka", quantity_grams: 200, calories: 180, protein: 9, carbs: 24, fat: 5, confidence: 0.92, source: "custom" },
    { name: "Steamed rice", quantity_grams: 250, calories: 328, protein: 6, carbs: 72, fat: 0.8, confidence: 0.95, source: "ifct" },
    { name: "Meat curry", quantity_grams: 150, calories: 230, protein: 20, carbs: 6, fat: 14, confidence: 0.7, source: "estimated" },
  ],
  hitl_questions: [
    { id: "q1", question: "Is this mutton or chicken?", type: "single_choice", options: ["Mutton", "Chicken"] },
    { id: "q2", question: "Homemade or restaurant?", type: "binary", options: ["Homemade", "Restaurant"] },
  ],
  total_calories: 738,
  confidence: 0.85,
};
