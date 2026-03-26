# PRD: Indian Food Calorie Tracker — MVP (React Web App)

**Version:** 0.1.0 (MVP)
**Author:** Arpit Nath
**Target:** Personal use → family beta (4 users) → brother-in-law's coaching clients (5-7 users)
**Stack:** React + TypeScript (client) | Node.js + TypeScript (server) | OpenClaw/Claude API | SQLite
**Timeline:** Ship v0.1 in one sitting. Iterate over 2 weeks of daily use.

---

## 1. What This Is

A conversational AI agent that tracks your Indian food intake. You send a photo of your meal, the agent analyzes it, asks 1-3 smart questions if uncertain, calculates calories and macros using Indian food nutrition data, and logs everything. Over time it learns your patterns and asks fewer questions.

This is NOT a calorie tracking app with AI bolted on. This is an AI agent with tools — the tracking is a byproduct of the agent's intelligence.

## 2. Why This Exists

Every calorie tracking app fails for Indian food because:

- Indian food is compositional (a thali = 6-8 items on one plate)
- Calorie variance within the same dish is enormous (dal = 80-250 kcal depending on preparation)
- 80%+ of Indian meals are homemade with household-specific recipes
- Portion sizes vary (different bowl sizes, different roti sizes across households)
- No app understands regional cuisines (Assamese thali ≠ Punjabi thali)

Tested across 5 real Indian meals, frontier vision models (2026) achieve 85-95% accuracy with 1-3 HITL questions — vs HealthifyMe's 60-75% with their custom CV models.

## 3. Core User Flow

```
User opens web app → takes/uploads photo of meal
    │
    ▼
Agent analyzes photo:
  - Identifies all food items
  - Detects vessels (plate type, bowl sizes)
  - Estimates portions
  - Checks memory for known meals/patterns
    │
    ▼
If confident (>85%): Shows result, asks for confirmation
If uncertain: Asks 1-3 specific questions (never generic)
    │
    ▼
User confirms or corrects
    │
    ▼
Agent calculates nutrition using IFCT/INDB data
Logs meal to database
Shows daily running total
Updates user memory/patterns
```

## 4. Pages & Components

### 4.1 Home / Dashboard (`/`)

The main screen. Shows:

- **Today's summary card:** Total kcal consumed / target. Macro breakdown (P/C/F in grams and percentages). Visual progress bar.
- **Meal log:** Chronological list of today's meals. Each entry shows: time, photo thumbnail, items detected, total kcal, macros. Tappable to expand full breakdown.
- **Quick action:** Large "Log Meal" button (camera icon) — this is the primary CTA, always visible.
- **Week view toggle:** Simple bar chart showing daily calorie totals for the past 7 days.

### 4.2 Log Meal Flow (`/log`)

This is the core experience. It must feel like a conversation, not a form.

**Step 1: Photo capture/upload**

- Camera capture (mobile browser) or file upload (desktop)
- Support drag-and-drop on desktop
- Show the photo prominently while analyzing
- Loading state: "Analyzing your meal..." with a subtle animation

**Step 2: Agent analysis display**

- Show detected items as a list with individual calorie estimates
- Each item shows: name, estimated quantity, calories, confidence indicator
- Items the agent is confident about are shown as "confirmed" (checkmark)
- Items with uncertainty are highlighted with a question

**Step 3: HITL Questions (conditional)**

- Only shown when agent is uncertain about specific items
- Questions appear inline, conversational style — not as a separate form
- Maximum 3 questions per meal
- Question types:
  - Single choice: "Is this mutton or chicken?" [Mutton] [Chicken]
  - Quantity confirm: "I count 2 rotis — correct?" [Yes] [No, ___ rotis]
  - Binary: "Homemade or restaurant?" [Homemade] [Restaurant]
  - Free text (rare): "What type of dal is this?"
- Each answer immediately updates the calorie estimate in real-time

**Step 4: Confirmation**

- Show final itemized breakdown with calories and macros per item
- Total meal calories prominently displayed
- "Confirm & Log" button
- "Edit" option to manually adjust any item quantity
- On confirm: saves to database, navigates back to dashboard with updated totals

### 4.3 Meal Detail (`/meal/:id`)

Expanded view of a logged meal:

- Original photo
- Full item breakdown with individual calories and macros
- Cooking method notes (if applicable)
- Timestamp
- Edit button (re-analyze or manually adjust)
- Delete button

### 4.4 Profile / Settings (`/settings`)

- **Daily calorie target:** Manual input (e.g., 2000 kcal)
- **Macro targets:** Protein/Carb/Fat percentage split (with presets: balanced, high-protein, low-carb)
- **My Vessels:** Saved vessels with estimated volumes (auto-populated over time, manually editable)
  - E.g., "Black ceramic plate = 10 inches", "Steel katori = 200ml"
- **My Common Meals:** Saved meal templates with pre-calculated nutrition
  - E.g., "Morning bhurji = 3 eggs, onion, tomato, 1 tsp oil = 290 kcal"
- **Cooking Defaults:** Default oil type (mustard/refined/ghee), default oil amount (light/medium/heavy), usual cooking style
- **Regional cuisine preference:** Dropdown (North Indian, South Indian, Assamese/NE, Bengali, Maharashtrian, etc.)

### 4.5 History (`/history`)

- Calendar view showing days with logged meals
- Daily total calories per day (color-coded: green = under target, red = over)
- Weekly/monthly averages
- Filterable by date range

## 5. Agent Architecture

### 5.1 Agent Runtime

The agent is built on OpenClaw (or similar framework) with Claude as the LLM backbone. It has 4 custom tools:

### 5.2 Tool Definitions

#### Tool 1: `log_meal`

**Purpose:** Analyze a meal photo, optionally with HITL answers, calculate nutrition, and store the result.

**Input:**

```typescript
{
  photo: string;           // base64 encoded image
  hitl_answers?: {         // optional, provided after initial analysis
    [question_id: string]: string;
  };
  override_items?: {       // optional, manual corrections
    item_name: string;
    quantity_grams: number;
  }[];
}
```

**Process:**

1. Send photo to vision model with a detailed analysis prompt (see Section 6)
2. Receive structured analysis: items, vessels, portions, confidence scores
3. Check `my_meals` memory — does this match a known meal?
4. If match confidence > 90%: use stored values, skip most HITL
5. If uncertain on any item: generate targeted HITL questions
6. After HITL answers received: calculate final nutrition via `nutrition_lookup`
7. Store meal in SQLite with all metadata
8. Update `my_meals` memory with any new patterns learned

**Output:**

```typescript
{
  meal_id: string;
  items: {
    name: string;
    quantity_grams: number;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    confidence: number;
    source: "ifct" | "indb" | "custom" | "estimated";
  }[];
  total_calories: number;
  total_protein: number;
  total_carbs: number;
  total_fat: number;
  hitl_questions?: {       // present if agent needs clarification
    id: string;
    question: string;
    type: "single_choice" | "quantity_confirm" | "binary" | "free_text";
    options?: string[];
  }[];
  daily_total: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    remaining_calories: number;
  };
}
```

#### Tool 2: `nutrition_lookup`

**Purpose:** Query the Indian food nutrition database for a specific food item.

**Input:**

```typescript
{
  food_name: string;           // e.g., "toor dal", "chapati", "chicken curry"
  quantity_grams: number;      // estimated or confirmed quantity
  cooking_method?: string;     // "boiled" | "tadka" | "fried" | "gravy" | "dry"
  preparation_style?: string;  // "homemade" | "restaurant" | "street_food"
}
```

**Process:**

1. Search IFCT 2017 database for exact or fuzzy match on food_name
2. If not found in IFCT, search INDB recipe database
3. If not found in either, search user's custom recipes
4. If still not found, use LLM estimation with confidence flag
5. Apply cooking method calorie adjustments:
   - Plain/boiled: base IFCT value
   - Light tadka (1 tsp oil): +40-45 kcal
   - Medium fry (1 tbsp oil): +120 kcal
   - Deep fried: +60% of base
   - Cream/butter-based: +80-100 kcal per serving
   - Restaurant: +30-50% over homemade
6. Scale to actual quantity_grams (IFCT data is per 100g)

**Output:**

```typescript
{
  food_name: string;
  matched_to: string;          // what it matched in the database
  source: "ifct" | "indb" | "custom" | "estimated";
  per_100g: { calories, protein, carbs, fat };
  actual: { calories, protein, carbs, fat };   // scaled to quantity
  adjustments_applied: string[];               // e.g., ["restaurant +35%", "tadka +45kcal"]
}
```

#### Tool 3: `daily_summary`

**Purpose:** Get nutrition totals for a given day.

**Input:**

```typescript
{
  date?: string;    // ISO date, defaults to today
}
```

**Output:**

```typescript
{
  date: string;
  meals: {
    id: string;
    time: string;
    items_summary: string; // "Dal chawal + chicken bhuna + 2 rotis"
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }
  [];
  totals: {
    (calories, protein, carbs, fat);
  }
  targets: {
    (calories, protein, carbs, fat);
  }
  remaining: {
    (calories, protein, carbs, fat);
  }
  macro_split: {
    (protein_pct, carbs_pct, fat_pct);
  }
}
```

#### Tool 4: `my_meals`

**Purpose:** Read and write the user's personal meal memory — known vessels, common meals, cooking defaults, and learned patterns.

**Input (read):**

```typescript
{
  action: "lookup";
  query?: string;              // optional search term
  type?: "vessel" | "meal" | "cooking_default" | "all";
}
```

**Input (write):**

```typescript
{
  action: "save";
  type: "vessel" | "meal" | "cooking_default";
  data: {
    name: string;
    // For vessel: { size_inches?: number, volume_ml?: number, material?: string }
    // For meal: { items: [...], total_calories: number, frequency: string }
    // For cooking_default: { key: string, value: string }
  }
}
```

**Output:**

```typescript
{
  matches: {
    name: string;
    type: string;
    data: any;
    last_used: string;
    frequency: number; // how many times this has appeared
  }
  [];
}
```

## 6. Vision Analysis Prompt

This is the core prompt sent to the vision model with each meal photo. It must be precise:

```
Analyze this photo of an Indian meal. Provide a structured analysis:

1. SCENE: Describe the plate/vessel type, estimated size, and material (steel thali, ceramic plate, brass plate, etc.)

2. ITEMS: For each food item detected:
   - Name (use Indian food names, not Western equivalents — "bhurji" not "scrambled eggs")
   - Category (roti/bread, rice, dal/lentil, sabzi/vegetable, meat/protein, accompaniment, dessert)
   - Estimated quantity in grams (use vessel size and reference objects for estimation)
   - Cooking method observed (dry, gravy, fried, tandoor, steamed, etc.)
   - Confidence level (high/medium/low)
   - If confidence is medium/low, explain WHY (what's ambiguous)

3. PORTIONS: Estimate portion sizes using:
   - Plate/vessel diameter as reference
   - Any utensils visible (standard fork = ~7.5 inches)
   - Relative sizes between items
   - For rotis/parathas: estimate diameter in inches
   - For bowls: estimate fill level (25%/50%/75%/full) and bowl volume in ml

4. CONTEXT:
   - Homemade or restaurant? (based on plating, garnish, vessel type)
   - Regional cuisine if identifiable (North Indian, South Indian, Bengali, Assamese, etc.)
   - Meal type (breakfast/lunch/dinner/snack)

5. UNCERTAINTIES: List anything you're not sure about that would significantly affect calorie calculation (>50 kcal difference). Frame these as specific questions you would ask the user.

Respond in JSON format.
```

## 7. Data Schema (SQLite)

```sql
-- User profile and settings
CREATE TABLE user_profile (
  id INTEGER PRIMARY KEY DEFAULT 1,
  name TEXT,
  daily_calorie_target INTEGER DEFAULT 2000,
  protein_target_pct INTEGER DEFAULT 30,
  carbs_target_pct INTEGER DEFAULT 40,
  fat_target_pct INTEGER DEFAULT 30,
  region TEXT DEFAULT 'north_indian',
  cooking_style TEXT DEFAULT 'homemade_moderate_oil',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Logged meals
CREATE TABLE meals (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,              -- ISO date YYYY-MM-DD
  time TEXT NOT NULL,              -- ISO time HH:MM
  meal_type TEXT,                  -- breakfast/lunch/dinner/snack
  photo_path TEXT,                 -- local path to saved photo
  items JSON NOT NULL,             -- full item breakdown
  total_calories REAL NOT NULL,
  total_protein REAL NOT NULL,
  total_carbs REAL NOT NULL,
  total_fat REAL NOT NULL,
  confidence REAL,                 -- overall confidence 0-1
  hitl_questions_asked INTEGER DEFAULT 0,
  analysis_raw JSON,               -- raw vision model response
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Personal memory: vessels, common meals, defaults
CREATE TABLE my_memory (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,               -- vessel/meal/cooking_default/pattern
  name TEXT NOT NULL,
  data JSON NOT NULL,
  frequency INTEGER DEFAULT 1,     -- times this has been referenced
  last_used DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Indian food nutrition database (loaded from IFCT/INDB)
CREATE TABLE nutrition_db (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  food_code TEXT,                   -- IFCT food code if available
  food_name TEXT NOT NULL,
  food_name_hindi TEXT,
  food_group TEXT,
  source TEXT NOT NULL,             -- ifct/indb/custom
  calories_per_100g REAL,
  protein_per_100g REAL,
  carbs_per_100g REAL,
  fat_per_100g REAL,
  fiber_per_100g REAL,
  serving_size_g REAL,             -- typical serving size
  serving_description TEXT,         -- "1 medium katori" / "1 roti (7 inch)"
  region TEXT,                      -- regional association if any
  tags TEXT                         -- comma-separated: "vegetarian,everyday,quick"
);

-- Custom recipes (user-added)
CREATE TABLE custom_recipes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  ingredients JSON NOT NULL,        -- [{food_name, quantity_g, nutrition}]
  total_calories REAL,
  total_protein REAL,
  total_carbs REAL,
  total_fat REAL,
  serves INTEGER DEFAULT 1,
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

## 8. Indian Food Nutrition Data

### Primary Sources (load at setup)

**IFCT 2017:** npm package `@nodef/ifct2017` — 542 raw ingredients, 151 nutrients each. Install: `npm install @nodef/ifct2017`. This is for raw ingredients (rice, wheat flour, chicken, specific lentils, vegetables, oils).

**INDB:** Available as CSV from GitHub (`lindsayjaacks/Indian-Nutrient-Databank-INDB-`). 1,095 food items + 1,014 recipes with per-100g and per-serving values. Download and import into SQLite `nutrition_db` table.

### Cooking Method Adjustments

These are applied on top of base nutritional values:

| Cooking Method               | Calorie Adjustment   | Notes                               |
| ---------------------------- | -------------------- | ----------------------------------- |
| Boiled/steamed               | Base value           | No adjustment                       |
| Light tadka (1 tsp oil/ghee) | +40-45 kcal          | Standard dal, sabzi tadka           |
| Medium sauté (1 tbsp oil)    | +120 kcal            | Bhurji, stir-fry                    |
| Pan-fried (2 tbsp oil)       | +240 kcal            | Paratha, shallow fry                |
| Deep fried                   | +60% of base         | Poori, pakora, cutlet               |
| Cream/butter-based gravy     | +80-100 kcal/serving | Dal makhani, butter chicken         |
| Ghee on roti                 | +45 kcal per roti    | 1 tsp ghee                          |
| Restaurant vs homemade       | +30-50% total        | More oil/ghee in restaurant cooking |

### Common Vessel Volumes (defaults)

| Vessel               | Estimated Volume    | Notes                       |
| -------------------- | ------------------- | --------------------------- |
| Small steel katori   | 150 ml              | Standard accompaniment bowl |
| Medium steel katori  | 200 ml              | Standard dal/sabzi bowl     |
| Large steel katori   | 300 ml              | Large serving bowl          |
| Steel thali plate    | 10-12 inches        | Standard mess/canteen plate |
| Ceramic dinner plate | 10-11 inches        | Standard home plate         |
| Glass/tumbler        | 250 ml              | Standard steel glass        |
| Standard roti        | 7-8 inches diameter | Homemade wheat roti         |
| Restaurant roti      | 8-9 inches diameter | Slightly larger             |
| Paratha              | 7-8 inches diameter | Thicker than roti           |

## 9. React Client Architecture

```
src/
├── app/
│   ├── layout.tsx
│   ├── page.tsx                    // Dashboard (Home)
│   ├── log/page.tsx                // Log meal flow
│   ├── meal/[id]/page.tsx          // Meal detail
│   ├── history/page.tsx            // History calendar
│   └── settings/page.tsx           // Profile & settings
├── components/
│   ├── MealCard.tsx                // Single meal entry in dashboard
│   ├── DailySummary.tsx            // Calorie/macro summary card
│   ├── PhotoCapture.tsx            // Camera/upload component
│   ├── AnalysisResult.tsx          // Shows detected items + estimates
│   ├── HITLQuestion.tsx            // Single conversational question
│   ├── HITLFlow.tsx                // Manages question sequence
│   ├── MacroBar.tsx                // Visual macro breakdown bar
│   ├── WeekChart.tsx               // 7-day calorie bar chart
│   └── ItemEditor.tsx              // Edit individual item quantity
├── hooks/
│   ├── useAgent.ts                 // Calls the agent API
│   ├── useMeals.ts                 // CRUD for meals
│   └── useProfile.ts              // User profile/settings
├── lib/
│   ├── api.ts                      // API client
│   ├── types.ts                    // TypeScript interfaces
│   └── utils.ts                    // Calorie formatting, date helpers
└── styles/
    └── globals.css
```

### Tech Choices

- **Framework:** Next.js 14+ with App Router (or Vite + React if simpler)
- **Styling:** Tailwind CSS — fast to build, clean mobile-first design
- **State:** React hooks + local state. No Redux/Zustand needed at MVP scale.
- **Charts:** Recharts for the week view bar chart
- **Camera:** Native HTML5 `<input type="file" accept="image/*" capture="environment">` for mobile camera access
- **API calls:** fetch with async/await, no axios needed

### Design Principles

- **Mobile-first.** 90%+ of usage will be on phone (taking photos of meals). Design for 375px width first.
- **Dark mode default.** Fitness/health apps look better in dark mode. Single theme for MVP.
- **Conversational, not form-like.** The HITL questions should feel like chatting with a knowledgeable friend, not filling out a nutrition spreadsheet.
- **One primary action per screen.** Dashboard → "Log Meal" button. Log screen → photo upload. Analysis → confirm or answer questions.
- **Speed over beauty at MVP.** Ship functional first, polish later.

## 10. Server Architecture

```
server/
├── index.ts                        // Express server entry
├── agent/
│   ├── agent.ts                    // OpenClaw agent configuration
│   ├── tools/
│   │   ├── logMeal.ts              // log_meal tool implementation
│   │   ├── nutritionLookup.ts      // nutrition_lookup tool implementation
│   │   ├── dailySummary.ts         // daily_summary tool implementation
│   │   └── myMeals.ts             // my_meals memory tool implementation
│   └── prompts/
│       └── visionAnalysis.ts       // The vision prompt template
├── db/
│   ├── schema.ts                   // SQLite schema setup
│   ├── migrations.ts               // DB migrations
│   └── seed.ts                     // Load IFCT/INDB data
├── routes/
│   ├── meals.ts                    // REST endpoints for meals
│   ├── analysis.ts                 // Photo analysis endpoint
│   ├── profile.ts                  // User profile endpoints
│   └── summary.ts                  // Daily/weekly summary endpoints
└── data/
    ├── ifct/                       // IFCT 2017 data files
    ├── indb/                       // INDB CSV data
    └── common-recipes.json         // 50-100 hand-curated common Indian recipes
```

## 11. API Endpoints

```
POST   /api/analyze          — Send photo, get analysis + HITL questions
POST   /api/analyze/confirm  — Send HITL answers, get final result + log meal
GET    /api/meals?date=      — Get meals for a date
GET    /api/meals/:id        — Get single meal detail
PUT    /api/meals/:id        — Edit a meal
DELETE /api/meals/:id        — Delete a meal
GET    /api/summary?date=    — Get daily summary
GET    /api/summary/week     — Get 7-day summary
GET    /api/profile          — Get user profile/settings
PUT    /api/profile          — Update profile/settings
GET    /api/memory           — Get all saved vessels/meals/defaults
POST   /api/memory           — Save new vessel/meal/default
```

## 12. MVP Scope — What to Build vs What to Skip

### Build Now (v0.1)

- Photo upload + vision analysis
- HITL question flow (choice buttons, not free text)
- Meal logging to SQLite
- Daily calorie/macro dashboard
- IFCT 2017 data loaded locally
- 30-50 common Indian recipe entries (manually curated)
- Basic settings (calorie target, macro split)

### Build in Week 2 (v0.2)

- My Meals memory (learn vessels, common meals)
- History view with calendar
- Week chart
- Custom recipe saving ("save this meal as 'my morning bhurji'")
- Improved portion estimation using learned vessel sizes

### Build Later (v0.3+)

- Meal suggestions ("you usually have dal chawal on Mondays")
- Nutritional coaching ("your protein is consistently low, consider...")
- Export data (CSV/PDF for sharing with trainer)
- Multi-user support (for brother-in-law's coaching clients)
- PWA for mobile home screen installation

### Never Build (someone else solves this)

- Custom ML models for food recognition (use frontier vision models)
- Barcode scanning (other apps do this fine)
- Exercise/workout tracking (separate concern)
- Meal planning/recipe suggestions
- Social features

## 13. Success Metrics (2-week personal test)

After using this daily:

1. **Can I log 3 meals a day in under 30 seconds each?** — If not, the friction is too high.
2. **Does the agent ask fewer questions by day 14 than day 1?** — If not, the learning layer isn't working.
3. **Are calorie estimates within 15% of manual calculation?** — If not, the nutrition data or portion estimation needs work.
4. **Am I still using it every day?** — If I stop, the product failed regardless of accuracy.
5. **Would I recommend it to my wife/brother-in-law?** — If not, it's not good enough for anyone else.
