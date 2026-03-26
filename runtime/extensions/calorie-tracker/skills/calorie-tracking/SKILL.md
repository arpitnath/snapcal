---
name: calorie-tracking
description: Indian food calorie tracking with photo analysis, nutrition lookup, portion estimation, and meal memory
---

# Indian Food Calorie Tracking

## Photo Analysis Protocol

When analyzing a meal photo:
1. Identify ALL items on the plate using Indian food names
2. Detect vessel type and estimate size (steel thali, ceramic plate, brass plate, katori)
3. Estimate portions using the vessel as size reference
4. Note cooking style: dry/gravy, visible tadka, char marks, oil sheen
5. Detect homemade vs restaurant from plating, garnish, vessel type
6. Identify regional cuisine from visual cues (banana leaf = South/NE Indian, steel thali = North Indian/canteen)

## Common Indian Food Calorie Ranges (per serving)

| Item | Serving | Kcal Range |
|------|---------|------------|
| Plain dal (1 katori) | 200ml | 120-150 |
| Dal tadka | 200ml | 170-200 |
| Dal makhani | 200ml | 250-300 |
| Steamed rice (1 cup) | 160g | 200-240 |
| Roti (plain, 7 inch) | 35g | 100-120 |
| Roti with ghee | 40g | 145-165 |
| Paratha (plain) | 60g | 190-210 |
| Chicken curry (1 katori) | 200g | 200-250 |
| Mutton curry (1 katori) | 200g | 220-280 |
| Egg bhurji (2 eggs) | 150g | 200-220 |
| Aloo sabzi (1 katori) | 150g | 120-160 |
| Paneer butter masala | 200g | 300-350 |
| Raita (1 small katori) | 100g | 60-80 |
| Papad (1 roasted) | 15g | 40-50 |

## Cooking Method Impact

| Method | Adjustment |
|--------|-----------|
| Light tadka (1 tsp oil/ghee) | +40-45 kcal |
| Medium saute (1 tbsp oil) | +120 kcal |
| Deep fried | +60% of base |
| Cream/butter gravy | +80-100 kcal/serving |
| Restaurant vs homemade | +30-50% more calories |
| Ghee on roti | +45 kcal per roti |

## Portion Estimation

- Standard steel katori filled to top = 200ml = ~200g for dal/gravy
- Rice on plate: palm-sized mound = 150g, full quarter-plate = 250-300g
- Roti size: compare to plate edge. Standard 7-inch roti on 10-inch plate has visible margin
- Meat pieces: count visible bones. 3-4 bone-in pieces = ~150g mutton

Use the nutrition_lookup tool for database values. Your estimates are fallbacks only.
