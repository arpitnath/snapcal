# PRD: Indian Food Calorie Tracker — Main Product (React Native Mobile App)

**Version:** 1.0.0
**Author:** Arpit Nath
**Prerequisite:** MVP (React web app) tested for 2+ weeks with 4 family users + 5-7 coaching clients
**Stack:** React Native + TypeScript (client) | Node.js + TypeScript (API server) | Claude API | PostgreSQL + Redis | AWS/Railway
**Target:** Indian fitness-conscious users (18-40) + Indian diaspora globally

---

## 1. Product Vision

The only calorie tracker that actually works for Indian food. Not a calorie app with AI bolted on — an intelligent food agent that knows Indian cuisine, learns your cooking style, and gets smarter every meal.

**Positioning:** "Cal AI for Indian food" — but with a learning agent that HealthifyMe's bolt-on Snap feature can't replicate.

**One-liner for App Store:** Snap your dal chawal. Get accurate calories. No more guessing ghee.

## 2. What We Learned From MVP

This section is filled in AFTER the 2-week MVP test. Document:

- [ ] Average time to log a meal (target: <30 seconds)
- [ ] HITL questions per meal at day 1 vs day 14 (should decrease)
- [ ] Calorie accuracy vs manual calculation (target: within 15%)
- [ ] Which meals were easy (dal chawal) vs hard (biryani, thalis)
- [ ] What my wife, brother-in-law, and brother complained about
- [ ] What features they asked for that the MVP didn't have
- [ ] Brother-in-law's feedback on using it with coaching clients
- [ ] Retention: did all 4 family testers use it every day for 2 weeks?

**DO NOT proceed with this PRD until the above is filled in with real data. Building on assumptions is what kills products.**

## 3. Target Users

### Primary: Indian gym-goers & fitness enthusiasts (18-35)

People actively trying to get in shape, build muscle, or lose weight. They WANT to track calories but existing apps make it too hard for Indian food. They've tried HealthifyMe or MyFitnessPal and given up.

Key characteristics:

- Eat primarily homemade Indian food (70-80% of meals)
- Eat out 3-5 times per week (restaurants, canteens, street food)
- Own an Android phone (95%+ of Indian market)
- Comfortable with English + Hindi (app should support both)
- Price sensitive: will pay ₹499-999/month if it genuinely works
- Already follow fitness influencers on Instagram/YouTube

### Secondary: Diet coaches & personal trainers

People like Arpit's brother-in-law who manage 5-50 clients. They need clients to log meals accurately so they can provide dietary guidance. Currently relying on WhatsApp photos + manual analysis.

Key characteristics:

- Need to see client meal logs remotely
- Want to set calorie/macro targets per client
- Need accuracy (they'll validate against their own knowledge)
- Willing to pay more for a "coach" tier
- Distribution channel: each coach brings their clients as users

### Tertiary: Indian diaspora (US, UK, Middle East, Singapore)

30M+ Indians abroad who eat Indian food daily but can't use Cal AI/MFP because those apps don't understand dal and roti. They CAN pay $9.99/month (USD pricing).

## 4. Business Model

### Pricing

**Free tier:**

- 3 meal scans per day (enough for regular use)
- Basic daily summary
- 7-day history
- Standard IFCT/INDB database

**Pro tier — ₹799/month or ₹4,999/year (India) | $9.99/month or $59.99/year (global):**

- Unlimited scans
- Full meal memory & learning (the agent gets smarter)
- Detailed macro/micro tracking
- 90-day history with trends
- Custom recipes
- Export data for coaches
- Priority analysis speed

**Coach tier — ₹1,999/month (India) | $24.99/month (global):**

- Everything in Pro
- Manage up to 20 clients
- Set targets per client
- View client meal logs
- Weekly nutrition report per client
- Client gets Pro features included

### Unit Economics Target

- LTV: $40-60 per user (6-month average subscription)
- CAC: $5-15 (blended organic + paid)
- LLM cost per user/month: $1-3 (depends on usage, model routing)
- Gross margin target: 70%+

### Revenue Target Milestones

- Month 3: 500 paying users → $5K MRR
- Month 6: 1,000 paying users → $10K MRR
- Month 12: 3,000 paying users → $30K MRR

## 5. App Architecture

### 5.1 Screen Map

```
App
├── Onboarding (first launch only)
│   ├── Welcome / value prop (3 screens max)
│   ├── Goal setting (lose weight / gain muscle / maintain)
│   ├── Basic info (age, weight, height, activity level)
│   ├── → Auto-calculate calorie target (Mifflin-St Jeor)
│   ├── Regional cuisine preference
│   └── Paywall (free trial → Pro)
│
├── Home / Dashboard (main tab)
│   ├── Today's calories consumed / target
│   ├── Macro rings (protein, carbs, fat)
│   ├── Meal timeline (today's logged meals)
│   ├── "Log Meal" FAB button
│   └── Quick stats (streak, weekly average)
│
├── Log Meal (modal/full screen)
│   ├── Camera capture (primary) / Gallery upload
│   ├── Analysis overlay (items detected on photo)
│   ├── HITL conversation (inline questions)
│   ├── Confirmation + adjustments
│   └── Logged confirmation (celebration animation)
│
├── History (second tab)
│   ├── Calendar view (daily totals, color coded)
│   ├── Day detail (expand any day)
│   ├── Weekly summary cards
│   └── Monthly trend chart
│
├── My Food (third tab)
│   ├── Common meals (auto-learned + manually saved)
│   ├── Custom recipes
│   ├── My vessels (learned sizes)
│   ├── Quick log (tap a saved meal to log instantly)
│   └── Search IFCT/INDB database
│
├── Profile (fourth tab)
│   ├── Goals & targets
│   ├── Personal info
│   ├── Cooking defaults
│   ├── Subscription management
│   ├── Coach connection (if applicable)
│   ├── Export data
│   └── Settings (language, notifications, units)
│
└── Coach Dashboard (separate section, coach tier only)
    ├── Client list
    ├── Client detail (their meals, adherence, trends)
    ├── Set targets per client
    └── Weekly report generation
```

### 5.2 Core Flow: Log a Meal

This is the most critical flow. Every friction point here directly impacts retention.

**Happy path (known meal, <15 seconds):**

```
1. Tap FAB "+" button on dashboard
2. Camera opens immediately (no intermediate screen)
3. Snap photo
4. 2-3 second analysis with loading animation
5. Agent recognizes: "Your usual dal chawal with chicken
   bhuna. 2 rotis. ~820 kcal. ✓ Log?"
6. Tap confirm
7. Celebration micro-animation
8. Back to dashboard with updated totals
```

**Standard path (new meal, 20-30 seconds):**

```
1. Tap FAB → Camera → Snap photo
2. Analysis: shows detected items with calories
3. Agent asks 1-2 questions inline:
   "Is this mutton or chicken?" → [Mutton] [Chicken]
   "How many rotis?" → [1] [2] [3] [4]
4. Updates estimates in real-time as you answer
5. "Total: 920 kcal. ✓ Log?"
6. Confirm → logged
```

**Complex path (restaurant thali, 30-45 seconds):**

```
1. Snap photo of thali
2. Agent detects 6-7 items, shows list
3. 2-3 questions for ambiguous items:
   "The white item — raita or kheer?" → [Raita] [Kheer]
   "How many rotis under the papad?" → [1] [2]
   "Restaurant or canteen?" → [Restaurant] [Canteen]
4. Shows itemized breakdown
5. User can tap any item to adjust quantity
6. Confirm → logged
```

**Quick log (saved meal, <5 seconds):**

```
1. Tap FAB → "Quick Log" option
2. Shows list of common/saved meals with photos
3. Tap "Morning bhurji + bread"
4. "290 kcal. ✓ Log?"
5. Confirm → done
```

### 5.3 Notification Strategy

Notifications are critical for retention but must not be annoying.

- **Meal reminders:** Gentle nudge at typical meal times if no meal logged yet. "Had lunch? 📸" — at 1:30 PM if no lunch logged. User can configure times or disable.
- **Daily summary:** Evening push at 8 PM: "Today: 1,650 kcal. You're 350 under target. 🎯"
- **Streak:** "5-day logging streak! 🔥" — gamification light.
- **Weekly insight:** Monday morning: "Last week you averaged 1,800 kcal/day. Protein was 12% below target."
- **NEVER:** Marketing pushes, feature announcements, "We miss you" guilt trips.

### 5.4 Offline Support

Many Indian users have spotty connectivity. The app must work partially offline:

- **Photo capture:** Always works. Queue photos for analysis when online.
- **Quick log (saved meals):** Works fully offline. Uses cached nutrition data.
- **Manual entry:** Works offline.
- **Dashboard/history:** Works offline (reads from local SQLite).
- **Photo analysis:** Requires internet (API call to Claude). Show clear "waiting for connection" state.
- **Sync:** When back online, sync queued analyses and update server.

## 6. Technical Architecture

### 6.1 Client (React Native)

```
src/
├── navigation/
│   ├── TabNavigator.tsx           // Bottom tab bar
│   ├── RootNavigator.tsx          // Stack navigator (modals, onboarding)
│   └── types.ts                   // Navigation type definitions
├── screens/
│   ├── onboarding/
│   │   ├── WelcomeScreen.tsx
│   │   ├── GoalScreen.tsx
│   │   ├── ProfileSetupScreen.tsx
│   │   └── PaywallScreen.tsx
│   ├── home/
│   │   └── DashboardScreen.tsx
│   ├── log/
│   │   ├── CameraScreen.tsx
│   │   ├── AnalysisScreen.tsx
│   │   └── QuickLogScreen.tsx
│   ├── history/
│   │   ├── HistoryScreen.tsx
│   │   └── DayDetailScreen.tsx
│   ├── food/
│   │   ├── MyFoodScreen.tsx
│   │   ├── RecipeDetailScreen.tsx
│   │   └── DatabaseSearchScreen.tsx
│   ├── profile/
│   │   ├── ProfileScreen.tsx
│   │   └── SettingsScreen.tsx
│   └── coach/
│       ├── ClientListScreen.tsx
│       └── ClientDetailScreen.tsx
├── components/
│   ├── meal/
│   │   ├── MealCard.tsx
│   │   ├── ItemBreakdown.tsx
│   │   ├── MacroRings.tsx
│   │   └── CalorieProgress.tsx
│   ├── hitl/
│   │   ├── HITLContainer.tsx
│   │   ├── ChoiceQuestion.tsx
│   │   ├── QuantityQuestion.tsx
│   │   └── BinaryQuestion.tsx
│   ├── common/
│   │   ├── Button.tsx
│   │   ├── Card.tsx
│   │   ├── ProgressBar.tsx
│   │   └── LoadingOverlay.tsx
│   └── charts/
│       ├── WeekBarChart.tsx
│       ├── MacroDonut.tsx
│       └── TrendLine.tsx
├── hooks/
│   ├── useAgent.ts                // Agent API communication
│   ├── useMeals.ts                // Meal CRUD + offline queue
│   ├── useProfile.ts              // Profile & settings
│   ├── useMemory.ts               // My meals / vessels / defaults
│   └── useSubscription.ts         // IAP management
├── services/
│   ├── api.ts                     // HTTP client with auth
│   ├── camera.ts                  // Camera capture + permissions
│   ├── storage.ts                 // AsyncStorage + SQLite local cache
│   ├── notifications.ts           // Push notification setup
│   ├── analytics.ts               // Event tracking (PostHog/Amplitude)
│   └── purchases.ts               // RevenueCat for subscriptions
├── db/
│   ├── local.ts                   // Local SQLite for offline support
│   └── sync.ts                    // Sync local ↔ server
├── store/
│   └── index.ts                   // Zustand store (minimal global state)
├── utils/
│   ├── nutrition.ts               // Calorie calculations, macro math
│   ├── formatting.ts              // Number formatting, date helpers
│   └── constants.ts               // App-wide constants
└── assets/
    ├── images/
    └── fonts/
```

### 6.2 Server Architecture

```
server/
├── src/
│   ├── index.ts                   // Express/Fastify entry
│   ├── middleware/
│   │   ├── auth.ts                // JWT authentication
│   │   ├── rateLimit.ts           // Per-user rate limiting
│   │   └── subscription.ts        // Check subscription tier
│   ├── routes/
│   │   ├── auth.ts                // Login, register, refresh token
│   │   ├── analysis.ts            // Photo analysis endpoints
│   │   ├── meals.ts               // Meal CRUD
│   │   ├── summary.ts             // Daily/weekly/monthly summaries
│   │   ├── memory.ts              // User memory (vessels, meals, defaults)
│   │   ├── profile.ts             // User profile
│   │   ├── recipes.ts             // Custom recipes
│   │   ├── coach.ts               // Coach tier endpoints
│   │   └── webhooks.ts            // RevenueCat subscription webhooks
│   ├── agent/
│   │   ├── agent.ts               // Agent orchestration
│   │   ├── tools/
│   │   │   ├── logMeal.ts
│   │   │   ├── nutritionLookup.ts
│   │   │   ├── dailySummary.ts
│   │   │   └── myMeals.ts
│   │   ├── prompts/
│   │   │   ├── visionAnalysis.ts  // Vision prompt
│   │   │   └── hitlGeneration.ts  // Smart question generation
│   │   └── modelRouter.ts         // Route to Haiku/Sonnet/Opus based on complexity
│   ├── db/
│   │   ├── schema.ts              // PostgreSQL schema
│   │   ├── migrations/            // Database migrations
│   │   └── queries/               // Typed SQL queries
│   ├── services/
│   │   ├── nutritionDB.ts         // IFCT/INDB query service
│   │   ├── imageStorage.ts        // S3/R2 photo storage
│   │   ├── cache.ts               // Redis caching layer
│   │   └── analytics.ts           // Server-side event tracking
│   └── jobs/
│       ├── weeklyReport.ts        // Generate weekly summaries
│       └── memoryUpdate.ts        // Update learned patterns
├── data/
│   ├── ifct/                      // IFCT 2017 data
│   ├── indb/                      // INDB recipe data
│   └── common-recipes.json        // Curated common recipes
└── scripts/
    ├── seed.ts                    // Seed nutrition database
    └── migrate.ts                 // Run migrations
```

### 6.3 Model Routing (Cost Optimization)

Not every meal needs a frontier model. Route intelligently:

| Scenario                                                      | Model              | Approx Cost/Call | Latency |
| ------------------------------------------------------------- | ------------------ | ---------------- | ------- |
| Known meal from memory (quick log)                            | No API call needed | $0               | Instant |
| Simple meal (dal chawal, roti sabzi) matching learned pattern | Haiku              | ~$0.001          | <2s     |
| Standard meal needing analysis                                | Sonnet             | ~$0.01           | 2-4s    |
| Complex meal (restaurant thali, new cuisine)                  | Opus               | ~$0.05           | 3-6s    |

**Router logic:**

1. Check my_meals memory — if >85% match to known meal, use cached nutrition (no API call)
2. If simple photo (1-3 items, clear separation), use Haiku for confirmation
3. If standard Indian meal (4-5 items, some ambiguity), use Sonnet
4. If complex (7+ items, restaurant thali, mixed dishes, new cuisine), use Opus

**Target: average LLM cost < $0.01 per meal after 2 weeks of learning.**

### 6.4 Database (PostgreSQL — production)

```sql
-- Users
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE,
  phone TEXT UNIQUE,                -- Indian users prefer phone auth
  name TEXT,
  age INTEGER,
  weight_kg REAL,
  height_cm REAL,
  activity_level TEXT,              -- sedentary/light/moderate/active
  goal TEXT,                        -- lose_weight/gain_muscle/maintain
  daily_calorie_target INTEGER,
  protein_pct INTEGER DEFAULT 30,
  carbs_pct INTEGER DEFAULT 40,
  fat_pct INTEGER DEFAULT 30,
  region TEXT,
  language TEXT DEFAULT 'en',       -- en/hi
  subscription_tier TEXT DEFAULT 'free',  -- free/pro/coach
  subscription_expires_at TIMESTAMPTZ,
  coach_id UUID REFERENCES users(id),     -- if user is linked to a coach
  timezone TEXT DEFAULT 'Asia/Kolkata',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Meals
CREATE TABLE meals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  date DATE NOT NULL,
  time TIME NOT NULL,
  meal_type TEXT,
  photo_url TEXT,                   -- S3/R2 URL
  items JSONB NOT NULL,
  total_calories REAL NOT NULL,
  total_protein REAL NOT NULL,
  total_carbs REAL NOT NULL,
  total_fat REAL NOT NULL,
  confidence REAL,
  hitl_questions_asked INTEGER DEFAULT 0,
  model_used TEXT,                  -- haiku/sonnet/opus/cached
  analysis_cost_usd REAL,          -- track per-meal API cost
  analysis_raw JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  INDEX idx_meals_user_date (user_id, date)
);

-- User memory
CREATE TABLE user_memory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  type TEXT NOT NULL,               -- vessel/meal/cooking_default/pattern
  name TEXT NOT NULL,
  data JSONB NOT NULL,
  frequency INTEGER DEFAULT 1,
  last_used TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  INDEX idx_memory_user_type (user_id, type)
);

-- Custom recipes
CREATE TABLE custom_recipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  ingredients JSONB NOT NULL,
  total_calories REAL,
  total_protein REAL,
  total_carbs REAL,
  total_fat REAL,
  serves INTEGER DEFAULT 1,
  is_public BOOLEAN DEFAULT FALSE,  -- community recipes
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Nutrition database (static, shared)
CREATE TABLE nutrition_db (
  id SERIAL PRIMARY KEY,
  food_code TEXT,
  food_name TEXT NOT NULL,
  food_name_hindi TEXT,
  aliases TEXT[],                    -- ["moong dal", "yellow dal", "split mung"]
  food_group TEXT,
  source TEXT NOT NULL,
  calories_per_100g REAL,
  protein_per_100g REAL,
  carbs_per_100g REAL,
  fat_per_100g REAL,
  fiber_per_100g REAL,
  serving_size_g REAL,
  serving_description TEXT,
  region TEXT,
  tags TEXT[],
  search_vector TSVECTOR,           -- full text search
  INDEX idx_nutrition_search (search_vector) USING GIN
);

-- Analytics: track what questions were asked and how accurate estimates were
CREATE TABLE analysis_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meal_id UUID REFERENCES meals(id),
  user_id UUID REFERENCES users(id),
  original_estimate JSONB,         -- what the agent first estimated
  final_result JSONB,              -- what it was after HITL corrections
  accuracy_delta REAL,             -- % difference between estimate and final
  questions_asked JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

## 7. Authentication & Payments

### Authentication

- **India:** Phone number + OTP (primary). Most Indian users don't have email-first accounts.
- **Global:** Email + password or Google OAuth.
- Use Firebase Auth or Supabase Auth for simplicity.

### Payments

- **India (Android):** Google Play Billing. Note: RBI regulations prevent auto-renewal. App must prompt manual resubscription. Use RevenueCat to manage this complexity.
- **India (iOS):** Apple IAP with standard auto-renewal.
- **Global:** Standard IAP via RevenueCat.
- **Coach tier:** Can be direct payment via Razorpay (India) to avoid 30% app store cut.

### Subscription Management

- Use **RevenueCat** for cross-platform subscription management.
- Webhook integration for server-side subscription status.
- Graceful downgrade: when subscription expires, don't delete data. Just limit to free tier features. Show "unlock" prompts, never hard blocks.

## 8. Distribution Strategy

### Phase 1: Organic (Month 1-2, $0 spend)

**Daily Instagram Reels / YouTube Shorts (the Cal AI playbook):**

- Content format: Snap Indian meal → show calorie result → "HealthifyMe said 400 kcal, we said 680 kcal — checked manually, actual was 650. We were 95% accurate."
- Post 3-6 short videos per day across Instagram, YouTube Shorts, Twitter
- Use the accuracy comparison angle — always show "us vs HealthifyMe" or "us vs MyFitnessPal"
- Hindi + English versions of every video

**Reddit / fitness communities:**

- r/IndianFitness, r/Indianfood, r/loseit, r/fitness
- Don't promote. Share genuine tracking experiences. "I've been tracking my Indian meals for 2 weeks — here's what I learned about dal calories"
- Build-in-public Twitter thread: "I'm building a calorie tracker that actually works for Indian food. Week 1 results..."

**Brother-in-law's coaching clients:**

- 5-7 clients use the app immediately.
- Each client shares meal photos socially. Organic reach.
- Brother-in-law recommends it to new clients. Every coaching client = guaranteed user.

**WhatsApp distribution:**

- Create shareable daily summary cards with app watermark.
- "Share your daily summary with your gym buddy" — native WhatsApp share.
- Fitness WhatsApp groups are huge in India. One share in a 200-person group = potential 20-50 installs.

### Phase 2: Paid (Month 3+, start at ₹50K/month = ~$600)

**Meta ads (Instagram/Facebook):**

- Target: 18-35, India, interests: gym, fitness, weight loss, bodybuilding, healthy eating
- Creative: Before/after accuracy comparison. "We tested 10 Indian meals. Here's how we compare."
- CTA: Free trial, no credit card.
- Start with ₹500/day ($6/day), measure CAC, scale what works.

**Influencer partnerships (micro):**

- Indian fitness micro-influencers (10K-100K followers): ₹5K-50K per post.
- Format: "I tracked my meals for a week with [app]. Here's what I found."
- Start with 5 influencers at ₹10K each = ₹50K total test budget.
- Measure: installs per influencer, trial-to-paid per influencer, double down on winners.

### Phase 3: Coach-led growth (Month 6+)

- Every coach who onboards brings 10-20 clients.
- Coach doesn't pay for client licenses — their subscription covers it.
- Target 50 coaches = 500-1000 client users.
- Coach ambassador program: coaches get commission on referrals.

## 9. Key Metrics to Track

### Acquisition

- Cost per install (CPI) by channel
- Install to trial-start rate
- Trial to paid conversion rate (target: 20-30%)
- CAC by channel

### Engagement

- Daily active users (DAU)
- Meals logged per user per day (target: 2-3)
- Average time to log a meal (target: <30 seconds for known meals)
- HITL questions per meal (should decrease over time)
- Quick log usage rate (should increase over time)

### Retention

- Day 1 / Day 7 / Day 30 retention (targets: 60% / 30% / 15%)
- Logging streak length (average and distribution)
- Subscription renewal rate (critical for India's manual renewal)
- Churn by cohort

### Product Quality

- Average confidence score per analysis
- Accuracy delta (initial estimate vs final after HITL)
- Most commonly corrected items (improve these in the model)
- LLM cost per meal (target: <$0.01 average)
- Server response time for analysis (target: <5 seconds)

## 10. Analytics & Tooling

- **Analytics:** PostHog (self-hosted, free tier generous enough) or Amplitude
- **Subscriptions:** RevenueCat
- **Error tracking:** Sentry
- **Push notifications:** Firebase Cloud Messaging (FCM)
- **Image storage:** Cloudflare R2 (cheap, no egress fees)
- **Server hosting:** Railway or Render (start cheap, migrate later)
- **Database:** Supabase PostgreSQL (free tier, managed)
- **Cache:** Upstash Redis (serverless, pay-per-use)

## 11. Localization

### Language Support

**v1.0:** English + Hindi (covers 85%+ of Indian fitness audience)
**v1.5:** Tamil, Telugu, Bengali, Marathi (top 4 regional languages by fitness app demand)

Localization applies to:

- App UI strings (standard i18n)
- HITL questions ("Is this mutton or chicken?" → "यह मटन है या चिकन?")
- Notification text
- Onboarding flow
- Food names in database (IFCT has Hindi names, leverage these)

The agent's conversational style should adapt: if user's language is set to Hindi, HITL questions come in Hindi. Analysis and food names in Hindi. Nutritional data in standard format.

## 12. Privacy & Compliance

- **Data storage:** All meal photos and personal data stored in Indian servers (AWS Mumbai or Indian cloud provider) for data residency compliance.
- **Photo handling:** Photos are sent to Claude API for analysis, then stored in user's account. Clear disclosure in onboarding: "Your meal photos are analyzed by AI and stored securely."
- **No photo sharing:** User photos are never shared, used for training, or shown to other users without explicit consent.
- **Data export:** Users can export all their data (meals, recipes, memory) as JSON/CSV at any time.
- **Account deletion:** Full data deletion within 24 hours of request. Comply with Google Play/App Store requirements.
- **DPDP Act compliance:** India's Digital Personal Data Protection Act 2023 — implement consent management, data minimization, purpose limitation.

## 13. What to Build vs Buy

| Component               | Build or Buy                 | Reasoning                     |
| ----------------------- | ---------------------------- | ----------------------------- |
| Photo analysis (vision) | Buy (Claude API)             | Frontier models > custom ML   |
| Nutrition database      | Build (IFCT + INDB + custom) | This IS the moat              |
| Agent orchestration     | Build                        | Core product, your expertise  |
| Authentication          | Buy (Firebase/Supabase Auth) | Commodity                     |
| Payments/subscriptions  | Buy (RevenueCat)             | Handles Play Store complexity |
| Push notifications      | Buy (FCM)                    | Standard                      |
| Image storage           | Buy (Cloudflare R2)          | Cheap, reliable               |
| Analytics               | Buy (PostHog)                | Self-hosted option            |
| App framework           | React Native                 | Cross-platform, your stack    |

## 14. Risk Register

| Risk                                    | Impact | Probability | Mitigation                                                                                                                                                            |
| --------------------------------------- | ------ | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude API costs spike                  | High   | Low         | Model routing (Haiku for simple, cache for known). Set per-user cost ceiling.                                                                                         |
| HealthifyMe upgrades to frontier models | High   | Medium      | The learning/memory layer is the moat, not the vision model. They can match accuracy but can't replicate personalized learning without rebuilding their architecture. |
| Low retention (users stop logging)      | High   | Medium      | Smart notifications. Reduce friction obsessively. Quick log for repeat meals. Celebrate streaks.                                                                      |
| India pricing too low for profitability | Medium | Medium      | Diaspora pricing ($9.99) subsidizes India pricing (₹799). Coach tier at higher ARPU.                                                                                  |
| Play Store rejects / policy issues      | Medium | Low         | Follow all guidelines. No health claims. Position as tracking tool, not medical device.                                                                               |
| Anthropic rate limits or API changes    | High   | Low         | Abstract LLM layer. Build adapter for Gemini/GPT as fallback.                                                                                                         |

## 15. Launch Checklist

Before public launch:

- [ ] MVP tested for 2+ weeks with 10+ users
- [ ] Accuracy validated at 85%+ with HITL on 100+ meals
- [ ] All 5 critical flows tested (happy path, standard, complex, quick log, coach view)
- [ ] Android build published to Play Store (India, US, UK, UAE, Singapore)
- [ ] iOS build published to App Store (same markets)
- [ ] RevenueCat integration tested (purchase, restore, cancel, manual renewal)
- [ ] 50+ common Indian recipes pre-loaded in database
- [ ] Hindi localization complete for all screens
- [ ] Privacy policy and terms of service published
- [ ] Sentry error tracking live
- [ ] Analytics tracking all key events
- [ ] 10 Instagram Reels pre-recorded for launch week
- [ ] Landing page live with email capture
- [ ] App Store screenshots and description optimized (ASO)
