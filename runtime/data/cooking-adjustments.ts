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

type CookingAdjustment = {
  method: CookingMethod;
  label: string;
  kcalAdd: number;
  kcalMultiplier: number;
};

const COOKING_ADJUSTMENTS: CookingAdjustment[] = [
  { method: "boiled", label: "Boiled/steamed", kcalAdd: 0, kcalMultiplier: 1.0 },
  { method: "steamed", label: "Steamed", kcalAdd: 0, kcalMultiplier: 1.0 },
  { method: "tadka_light", label: "Light tadka (1 tsp oil)", kcalAdd: 45, kcalMultiplier: 1.0 },
  { method: "tadka_medium", label: "Medium tadka (1 tbsp)", kcalAdd: 120, kcalMultiplier: 1.0 },
  { method: "sauteed", label: "Sauteed (1 tbsp oil)", kcalAdd: 120, kcalMultiplier: 1.0 },
  { method: "pan_fried", label: "Pan-fried (2 tbsp oil)", kcalAdd: 240, kcalMultiplier: 1.0 },
  { method: "deep_fried", label: "Deep fried", kcalAdd: 0, kcalMultiplier: 1.6 },
  { method: "cream_butter_gravy", label: "Cream/butter gravy", kcalAdd: 90, kcalMultiplier: 1.0 },
  { method: "dry_roasted", label: "Dry roasted", kcalAdd: 0, kcalMultiplier: 1.0 },
];

const PREPARATION_MULTIPLIERS: Record<PreparationStyle, number> = {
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
