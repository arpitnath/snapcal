import { fetchWithAuth } from "./auth";

export type MealItem = {
  name: string;
  quantity_grams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  cooking_method?: string;
  confidence?: number;
  source?: string;
};

export type Meal = {
  id: string;
  date: string;
  time: string;
  mealType: string | null;
  items: MealItem[];
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  confidence: number | null;
  photoPath: string | null;
};

export type DailySummary = {
  date: string;
  meals: Array<{
    id: string;
    time: string;
    meal_type: string;
    items_summary: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }>;
  meal_count: number;
  totals: { calories: number; protein: number; carbs: number; fat: number };
  targets: { calories: number; protein: number; carbs: number; fat: number };
  remaining: { calories: number; protein: number; carbs: number; fat: number };
};

export async function getMeal(id: string): Promise<Meal> {
  const res = await fetchWithAuth(`/api/meals/${id}`);
  return res.json();
}

export async function getMeals(date?: string): Promise<Meal[]> {
  const query = date ? `?date=${date}` : "";
  const res = await fetchWithAuth(`/api/meals${query}`);
  return res.json();
}

export async function getDailySummary(date?: string): Promise<DailySummary> {
  const query = date ? `?date=${date}` : "";
  const res = await fetchWithAuth(`/api/summary${query}`);
  return res.json();
}

export async function getWeeklySummary(): Promise<{
  days: Array<{
    date: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    meal_count: number;
  }>;
}> {
  const res = await fetchWithAuth("/api/summary/week");
  return res.json();
}

export async function deleteMeal(id: string) {
  const res = await fetchWithAuth(`/api/meals/${id}`, { method: "DELETE" });
  return res.json();
}

export async function updateProfile(data: Record<string, unknown>) {
  const res = await fetchWithAuth("/api/profile", {
    method: "PUT",
    body: JSON.stringify(data),
  });
  return res.json();
}

export async function logWeight(weight: number) {
  return updateProfile({ currentWeight: weight });
}

export async function quickLogMeal(meal: {
  items: MealItem[];
  mealType: string;
}) {
  const res = await fetchWithAuth("/api/meals", {
    method: "POST",
    body: JSON.stringify(meal),
  });
  return res.json();
}
