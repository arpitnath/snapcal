// Parse the agent's final text response to extract structured meal data
// The agent's response typically contains a JSON block from log_meal tool result

export type ParsedItem = {
  name: string;
  quantity_grams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  servings: number;
};

export type ParsedResult = {
  items: ParsedItem[];
  mealTotals: { calories: number; protein: number; carbs: number; fat: number };
  dailyTotals: { calories: number; remaining_calories: number } | null;
  mealType: string | null;
  healthScore: number; // 0-100
};

function detectMealType(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) return "breakfast";
  if (hour >= 11 && hour < 15) return "lunch";
  if (hour >= 15 && hour < 18) return "snack";
  return "dinner";
}

function calculateHealthScore(items: ParsedItem[]): number {
  if (items.length === 0) return 50;

  const totals = items.reduce(
    (acc, item) => ({
      calories: acc.calories + item.calories * item.servings,
      protein: acc.protein + item.protein * item.servings,
      carbs: acc.carbs + item.carbs * item.servings,
      fat: acc.fat + item.fat * item.servings,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  const totalMacroG = totals.protein + totals.carbs + totals.fat;
  if (totalMacroG === 0) return 50;

  const proteinPct = (totals.protein / totalMacroG) * 100;
  const carbsPct = (totals.carbs / totalMacroG) * 100;
  const fatPct = (totals.fat / totalMacroG) * 100;

  // Score based on how close to ideal macro split (30/40/30)
  let score = 100;
  score -= Math.abs(proteinPct - 30) * 1.2;
  score -= Math.abs(carbsPct - 40) * 0.8;
  score -= Math.abs(fatPct - 30) * 1.0;

  // Bonus for having protein > 20%
  if (proteinPct >= 20) score += 10;

  // Penalty for very high fat
  if (fatPct > 45) score -= 15;

  return Math.max(0, Math.min(100, Math.round(score)));
}

export function parseAgentResult(text: string): ParsedResult {
  const items: ParsedItem[] = [];

  // Try to find item data in the text
  // The agent typically outputs items in a structured way
  // Look for patterns like "Item: X, Calories: Y" or JSON-like structures
  const jsonMatch = text.match(/\{[\s\S]*?"items"[\s\S]*?\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      if (Array.isArray(parsed.items)) {
        for (const item of parsed.items) {
          items.push({
            name: String(item.name || "Unknown"),
            quantity_grams: Number(item.quantity_grams || 0),
            calories: Math.round(Number(item.calories || 0)),
            protein: Math.round(Number(item.protein || 0) * 10) / 10,
            carbs: Math.round(Number(item.carbs || 0) * 10) / 10,
            fat: Math.round(Number(item.fat || 0) * 10) / 10,
            servings: 1,
          });
        }
      }
    } catch {}
  }

  // Fallback: try to extract from markdown-like tables or lists
  if (items.length === 0) {
    const lines = text.split("\n");
    for (const line of lines) {
      // Match patterns like "- Roti (2): 240 kcal" or "1. Dal Tadka - 180 kcal, P:12g"
      const match = line.match(
        /[-•\d.]\s*(.+?)[\s:–-]+(\d+)\s*(?:kcal|cal)/i
      );
      if (match) {
        items.push({
          name: match[1].trim().replace(/[()]/g, ""),
          quantity_grams: 0,
          calories: parseInt(match[2]),
          protein: 0,
          carbs: 0,
          fat: 0,
          servings: 1,
        });
      }
    }
  }

  const mealTotals = items.reduce(
    (acc, item) => ({
      calories: acc.calories + item.calories * item.servings,
      protein: acc.protein + item.protein * item.servings,
      carbs: acc.carbs + item.carbs * item.servings,
      fat: acc.fat + item.fat * item.servings,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  // Try to extract daily totals
  let dailyTotals: ParsedResult["dailyTotals"] = null;
  const dailyMatch = text.match(
    /daily[_\s]?total[s]?.*?(\d+).*?remaining.*?(\d+)/i
  );
  if (dailyMatch) {
    dailyTotals = {
      calories: parseInt(dailyMatch[1]),
      remaining_calories: parseInt(dailyMatch[2]),
    };
  }

  return {
    items,
    mealTotals,
    dailyTotals,
    mealType: detectMealType(),
    healthScore: calculateHealthScore(items),
  };
}
