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
  healthScore: number;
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

  let score = 100;
  score -= Math.abs(proteinPct - 30) * 1.2;
  score -= Math.abs(carbsPct - 40) * 0.8;
  score -= Math.abs(fatPct - 30) * 1.0;
  if (proteinPct >= 20) score += 10;
  if (fatPct > 45) score -= 15;

  return Math.max(0, Math.min(100, Math.round(score)));
}

// Strip markdown bold/italic markers
function stripMd(s: string): string {
  return s.replace(/\*{1,3}/g, "").replace(/_{1,3}/g, "").trim();
}

function extractNumber(s: string): number {
  const m = s.match(/[\d,.]+/);
  return m ? parseFloat(m[0].replace(/,/g, "")) : 0;
}

export function parseAgentResult(text: string): ParsedResult {
  const items: ParsedItem[] = [];
  const clean = stripMd(text);

  // Strategy 1: Find JSON with "items" array
  const jsonMatch = text.match(/\{[\s\S]*?"items"\s*:\s*\[[\s\S]*?\]\s*\}/);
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

  // Strategy 2: Parse markdown table rows
  // Matches: | Roti | 120g | 204 kcal | 5.6g | 40.9g | 1.9g |
  if (items.length === 0) {
    const tableRows = clean.split("\n").filter((line) =>
      line.includes("|") && /\d+\s*(?:kcal|cal|g)/.test(line)
    );
    for (const row of tableRows) {
      const cells = row.split("|").map((c) => c.trim()).filter(Boolean);
      if (cells.length >= 3) {
        const name = cells[0].replace(/[🫓🥚🥔🌶️🍞🌭🥗🍗🍖]/g, "").trim();
        if (!name || name.toLowerCase().includes("item") || name.toLowerCase().includes("---")) continue;

        let cal = 0, protein = 0, carbs = 0, fat = 0, qty = 0;
        for (const cell of cells.slice(1)) {
          const val = extractNumber(cell);
          if (/kcal|cal/i.test(cell)) cal = val;
          else if (/^p[:\s]/i.test(cell) || /protein/i.test(cell)) protein = val;
          else if (/^c[:\s]/i.test(cell) || /carb/i.test(cell)) carbs = val;
          else if (/^f[:\s]/i.test(cell) || /fat/i.test(cell)) fat = val;
          else if (/g\b/.test(cell) && !cal) qty = val;
        }

        // If we found calories in a different position, scan all cells
        if (!cal) {
          for (const cell of cells) {
            const n = extractNumber(cell);
            if (n > 50 && n < 2000 && !cal) cal = n;
          }
        }

        if (name && cal > 0) {
          items.push({ name, quantity_grams: qty, calories: cal, protein, carbs, fat, servings: 1 });
        }
      }
    }
  }

  // Strategy 3: Parse markdown list items
  // Matches: - Roti (2): 240 kcal (P: 5.6g C: 40.9g F: 1.9g)
  // Also: - **Roti**: **240 kcal** (P: **5.6g** ...)
  if (items.length === 0) {
    const lines = clean.split("\n");
    for (const line of lines) {
      // Match: list marker + name + calories
      const match = line.match(
        /^[-•*\d.)\s]+(.+?)(?::|–|—|-)\s*~?(\d[\d,]*)\s*(?:kcal|cal)/i
      );
      if (match) {
        const name = match[1].replace(/[🫓🥚🥔🌶️🍞🌭🥗🍗🍖]/g, "").trim();
        const cal = parseInt(match[2].replace(/,/g, ""));

        // Try to extract macros from same line
        let protein = 0, carbs = 0, fat = 0;
        const pMatch = line.match(/P[:\s]*~?([\d.]+)\s*g/i);
        const cMatch = line.match(/C[:\s]*~?([\d.]+)\s*g/i);
        const fMatch = line.match(/F[:\s]*~?([\d.]+)\s*g/i);
        if (pMatch) protein = parseFloat(pMatch[1]);
        if (cMatch) carbs = parseFloat(cMatch[1]);
        if (fMatch) fat = parseFloat(fMatch[1]);

        if (name && cal > 0) {
          items.push({ name, quantity_grams: 0, calories: cal, protein, carbs, fat, servings: 1 });
        }
      }
    }
  }

  // Strategy 4: Find any "Total: X kcal" as fallback single item
  if (items.length === 0) {
    const totalMatch = clean.match(/total[:\s]*~?(\d[\d,]*)\s*(?:kcal|cal)/i);
    if (totalMatch) {
      items.push({
        name: "Meal (total)",
        quantity_grams: 0,
        calories: parseInt(totalMatch[1].replace(/,/g, "")),
        protein: 0, carbs: 0, fat: 0, servings: 1,
      });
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

  let dailyTotals: ParsedResult["dailyTotals"] = null;
  const dailyMatch = clean.match(
    /daily[_\s]?total[s]?.*?(\d[\d,]*)\s*(?:kcal|cal)?.*?remaining.*?(\d[\d,]*)/i
  );
  if (dailyMatch) {
    dailyTotals = {
      calories: parseInt(dailyMatch[1].replace(/,/g, "")),
      remaining_calories: parseInt(dailyMatch[2].replace(/,/g, "")),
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
