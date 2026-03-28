export type CookingMethod =
  | 'boiled'
  | 'steamed'
  | 'tadka_light'
  | 'tadka_medium'
  | 'sauteed'
  | 'pan_fried'
  | 'deep_fried'
  | 'cream_butter_gravy'
  | 'dry_roasted'
  | 'tandoor'
  | 'dum_cooking'
  | 'pressure_cooking';

export type PreparationStyle = 'homemade' | 'restaurant' | 'street_food';

const COOKING_ADJUSTMENTS = [
  { method: 'boiled', kcalAdd: 0, kcalMultiplier: 1.0 },
  { method: 'steamed', kcalAdd: 0, kcalMultiplier: 1.0 },
  { method: 'tadka_light', kcalAdd: 45, kcalMultiplier: 1.0 }, // 1 tsp oil — IFCT 2017
  { method: 'tadka_medium', kcalAdd: 120, kcalMultiplier: 1.0 }, // 1 tbsp oil — IFCT 2017
  { method: 'sauteed', kcalAdd: 120, kcalMultiplier: 1.0 }, // 1 tbsp oil
  { method: 'pan_fried', kcalAdd: 240, kcalMultiplier: 1.0 }, // 2 tbsp oil
  { method: 'deep_fried', kcalAdd: 0, kcalMultiplier: 1.6 }, // CFTRI: 1.6-1.8x range
  { method: 'cream_butter_gravy', kcalAdd: 150, kcalMultiplier: 1.0 }, // 2-3 tbsp cream + butter — HealthifyMe benchmark
  { method: 'dry_roasted', kcalAdd: 0, kcalMultiplier: 1.0 },
  { method: 'tandoor', kcalAdd: 0, kcalMultiplier: 1.0 }, // clay oven, minimal oil absorption
  { method: 'dum_cooking', kcalAdd: 0, kcalMultiplier: 1.05 }, // sealed steam-roast, minimal oil
  { method: 'pressure_cooking', kcalAdd: 0, kcalMultiplier: 1.0 }, // same as boiled
] as const;

const PREPARATION_MULTIPLIERS: Record<PreparationStyle, number> = {
  homemade: 1.0,
  restaurant: 1.35, // JAMA 2016, JFST 2019: restaurants +25-40%
  street_food: 1.45, // accounts for oil reuse, multiple frying steps
};

export function applyAdjustments(
  baseKcal: number,
  cookingMethod?: CookingMethod,
  preparationStyle?: PreparationStyle,
): number {
  let adjusted = baseKcal;

  if (cookingMethod) {
    const adj = COOKING_ADJUSTMENTS.find((a) => a.method === cookingMethod);
    if (adj) {
      adjusted = adjusted * adj.kcalMultiplier + adj.kcalAdd;
    }
  }

  if (preparationStyle) {
    adjusted *= PREPARATION_MULTIPLIERS[preparationStyle] ?? 1.0;
  }

  return Math.round(adjusted);
}
