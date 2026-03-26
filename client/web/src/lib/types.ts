export interface MealItem {
  name: string;
  quantity_grams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  confidence?: number;
  source?: string;
  cooking_method?: string;
}

export interface Meal {
  id: string;
  date: string;
  time: string;
  meal_type: string | null;
  items: MealItem[];
  total_calories: number;
  total_protein: number;
  total_carbs: number;
  total_fat: number;
  confidence: number | null;
  photo_path: string | null;
}

export interface HITLQuestion {
  id: string;
  question: string;
  type: "single_choice" | "quantity_confirm" | "binary" | "free_text";
  options?: string[];
}

export interface AnalysisResult {
  items: MealItem[];
  hitl_questions?: HITLQuestion[];
  total_calories: number;
  confidence: number;
}

export interface DailySummary {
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
}

export interface WeekSummary {
  days: Array<{
    date: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    meal_count: number;
  }>;
}

export interface UserProfile {
  name: string | null;
  daily_calorie_target: number;
  protein_target_pct: number;
  carbs_target_pct: number;
  fat_target_pct: number;
  region: string;
  cooking_style: string;
}
