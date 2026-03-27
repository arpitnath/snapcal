export type CookingMethod =
  | 'boiled'
  | 'steamed'
  | 'tadka_light'
  | 'tadka_medium'
  | 'sauteed'
  | 'pan_fried'
  | 'deep_fried'
  | 'cream_butter_gravy'
  | 'dry_roasted';

export type PreparationStyle = 'homemade' | 'restaurant' | 'street_food';

const COOKING_ADJUSTMENTS = [
  { method: 'boiled', kcalAdd: 0, kcalMultiplier: 1.0 },
  { method: 'steamed', kcalAdd: 0, kcalMultiplier: 1.0 },
  { method: 'tadka_light', kcalAdd: 45, kcalMultiplier: 1.0 },
  { method: 'tadka_medium', kcalAdd: 120, kcalMultiplier: 1.0 },
  { method: 'sauteed', kcalAdd: 120, kcalMultiplier: 1.0 },
  { method: 'pan_fried', kcalAdd: 240, kcalMultiplier: 1.0 },
  { method: 'deep_fried', kcalAdd: 0, kcalMultiplier: 1.6 },
  { method: 'cream_butter_gravy', kcalAdd: 90, kcalMultiplier: 1.0 },
  { method: 'dry_roasted', kcalAdd: 0, kcalMultiplier: 1.0 },
] as const;

const PREPARATION_MULTIPLIERS: Record<PreparationStyle, number> = {
  homemade: 1.0,
  restaurant: 1.35,
  street_food: 1.45,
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
