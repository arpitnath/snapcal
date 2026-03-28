# SnapCal: Main Agent — Product Experience & Technical Plan

> Finalized 2026-03-28. This is the source of truth for what we're building next.

---

## 1. Product Experience (What the user sees)

### Day 1: Zero friction entry

- Open app → camera → snap → food pins on photo → calories + macros → Confirm & Log. Done.
- No signup quiz. No onboarding wall. No "tell us about yourself" form.
- The app earns the right to ask questions by first proving it can identify your food.

### Day 1-3: Silent learning, no questions asked

- Every confirmed meal quietly builds your profile (what you eat, when, how much).
- Corrections ("that's paneer not egg") are stored. App doesn't ask "should I remember?" yet — too early, hasn't earned trust.
- Scans are stateless from user's perspective but data is accumulating.

### Day 3-7: Memory starts showing

- After a home-cooked meal: ONE optional micro-question — "Home-cooked dal can vary in oil. Want to tell me how yours is made?" — user can skip.
- Corrections now get "Should I remember this for next time?" prompt.
- If a repeat meal is detected: "Looks like your usual lunch?" → one-tap confirm (instant log, no Gemini scan) OR "Nope, scan this one" escape hatch.
- Scans silently get better — user's vessel sizes, cooking patterns, common items injected into identification.

### Day 7-14: Patterns surface

- One insight card at top of home screen (one at a time, dismissible):
  - "Your protein has been under 80g on 5 of 7 days — mostly at lunch."
  - "Saturday dinners average 300 cal more than weekday dinners."
- Tone: observational. "Here's what I noticed." No judgment, no advice.
- Morning briefing appears (first card on app open):
  - Yesterday summary, week context, one specific focus for today.
  - Feels like opening a personalized news feed, not a nagging notification.

### Day 14+: Actionable intelligence

- Evening nudge (in-app only, NOT push notification): "You've had 1,400 cal and 55g protein. Adding paneer tonight would close the gap."
- Weekly summary card (generated Sunday evening): shareable 9:16 card with avg cal, macros, trends, best day, streak, one focus item.
- Quick-confirm for repeat meals is now frequent — many meals are one-tap.
- The app knows your kitchen. Switching to any other tracker means starting from zero. This is the retention lock.

### Correction flow (any day, when user taps "Fix Results")

- Bottom sheet with structured options — NOT a chatbot:
  - "Wrong item" → fuzzy search list OR free text → Claude matches to DB
  - "Wrong portion" → slider / +/- buttons
  - "Wrong cooking style" → quick options (more ghee, restaurant style, etc.)
  - "Missing item" → add from DB
- After fix: "Remember this for next time?" → Yes/No
- Maximum: 1-3 taps. Done.

### Sharing (always available)

- Meal scan → shareable 9:16 card (photo + macros + daily progress)
- Weekly summary → shareable card (premium design, SnapCal watermark)
- Streak achievements → shareable card
- All rendered client-side via react-native-view-shot. No server-side rendering.

### What we will NOT build

- No chatbot / conversational UI
- No meal planning / recipe suggestions
- No barcode scanning
- No social feed
- No complex gamification (simple streaks only)
- No web app (mobile-only, camera is core)
- No push notifications for nudges (in-app only)
- No onboarding quiz

---

## 2. Technical Implementation Plan

### Phase 1a: Silent Foundation (build first)

**User Context Builder — data model + storage**
- New `user_food_context` table with JSONB columns in PostgreSQL
- Schema: vessels, cookingPatterns, repeatMeals, dietary, corrections
- Every meal confirmation writes to context (items, timing, portions)
- REST API: `GET /api/context/:userId`, internal writes only (no public POST)

**Silent Enrichment — context injection into Gemini prompt**
- On each scan: pull user context from Redis cache (TTL 1 hour, invalidate on new logs/corrections)
- If context exists: inject into Gemini vision prompt (known items, vessel sizes, cooking patterns, recent corrections)
- If context is empty (days 1-3): skip context block, use current stateless prompt unchanged
- Zero added latency — same Gemini call, just a longer prompt

**Repeat Meal Detection**
- SQL clustering: group meals by time-of-day bucket, cluster by item overlap (>70% = same meal)
- 2+ occurrences in 7 days = repeat meal, store canonical version
- At scan time: check for repeat match before calling Gemini
- Mobile: "Your usual lunch?" → "Yes, log it" / "Nope, scan this one"
- Confirmed repeat = instant log, skip Gemini entirely

### Phase 1b: User-Facing Corrections (build second)

**Correction Handler — structured UI + learning**
- New mobile bottom sheet component with structured correction options
- REST endpoint: `PATCH /api/meals/:id/items/:itemId` for simple corrections (wrong count, swap item, portion)
- WebSocket message type `correct-freetext` for free-text corrections that need Claude
- Decision logic: `needsClaudeForCorrection()` — only invoke Claude for free-text descriptions and complex cooking method reasoning
- "Remember this?" prompt → writes to UserFoodContext (corrections array + relevant section: cookingPatterns, vessels, or repeatMeals)

**Read-back loop (how corrections improve future scans):**
- Silent Enrichment reads corrections array and injects: "this user usually has 3 rotis not 2", "this user's dal uses less ghee"
- Pattern Engine (Phase 2) aggregates corrections into cooking pattern defaults
- Correction confidence increases with repetition (3 corrections about ghee → high confidence default)

### Phase 2: Pattern Engine + Basic Insights

**Pattern Engine — nightly BullMQ job**
- 7-day rolling averages (cal, protein, carbs, fat)
- Macro deficiency detection (under target X of 7 days)
- Timing pattern detection (median meal times)
- Weekday vs weekend calorie comparison
- Output stored per user in DB
- Job chains: pattern job completes → triggers briefing job (guarantees ordering)

**Insight Cards — home screen**
- After 7 days of data: one card at top of home screen
- Card types: weekly average, protein pattern, calorie pattern
- Dismissible, one at a time
- Progressive unlock: observation only (day 7-14), actionable (day 14+)

### Phase 3: Briefing Layer

**Morning Briefing**
- BullMQ scheduled job: pattern engine runs first → briefing job triggered after
- Pulls: yesterday's meals + 7-day aggregates + user context + patterns
- Claude Haiku generates 4-5 sentence briefing (not Sonnet — this is structured data formatting, not reasoning)
- Pre-computed and stored in DB. Displayed instantly on app open. No generation latency.

**Weekly Summary Card**
- Generated Sunday evening via BullMQ
- Aggregate week data into structured summary
- Rendered as shareable 9:16 card (client-side, same pattern as existing ShareCard.tsx)
- Includes: avg cal, macros, trends, best day, streak, one focus item

**Evening Context Card**
- If user opens app after 5 PM and hasn't logged dinner
- Shows remaining budget + suggestion based on patterns
- In-app only, never a push notification

### Phase 4: Share & Growth

- Enhanced share cards — premium design for meal cards, weekly summary, streak achievements
- Streak & progress — daily logging streak, weekly consistency score, monthly macro trends
- Measurement — thumbs up/down after each scan for accuracy tracking (simple, not intrusive)

### Phase 5: Coach Dashboard (post-beta validation only)

Minimal web dashboard. Coach invite link → client joins → coach sees weekly summaries + pattern alerts. Not building until consumer retention is proven.

---

## 3. Key Technical Decisions (locked)

| Decision | Choice | Why |
|----------|--------|-----|
| Briefing LLM | Haiku, not Sonnet | Formatting pre-computed data, not reasoning. Cost at scale. |
| Share card rendering | Client-side (react-native-view-shot) | Works, no infra overhead. YAGNI. |
| Correction contract | REST for simple, WebSocket for free-text | Most corrections don't need streaming. |
| Pattern detection | SQL + rules, no ML | Debuggable, sufficient for 6-1000 users. |
| Context storage | JSONB in PostgreSQL | Schema evolves fast. Default values for missing fields on read. |
| Context caching | Redis, 1hr TTL, invalidate on writes | Silent Enrichment can't add scan latency. |
| Quick-confirm | Always has "scan anyway" option | Protect trust ladder from false-positive confirms. |
| Briefing delivery | Pre-computed, displayed on app open | No generation latency. Not a push notification. |
| Job ordering | Pattern job → chains to briefing job | BullMQ doesn't guarantee cross-queue ordering. |

---

## 4. Product Principles (non-negotiable)

1. **Silent intelligence over chatbot** — the app "just knows you", no chat UI
2. **Progressive trust building** — accuracy trust (day 1-3) → memory trust (3-7) → insight trust (7-14) → advice trust (14+). Never skip a rung.
3. **Photo is the interface** — meal history = your photos with pins, not database entries
4. **Shareable by default** — every surface designed for Instagram stories / WhatsApp
5. **Indian food as first-class citizen** — chole bhature not "chickpea curry", regional variations, hidden calories in Indian cooking
6. **No onboarding walls** — collect info progressively from usage, not upfront quizzes

---

## 5. Market Context

Cal AI acquired by MyFitnessPal ($40M ARR, 15M downloads, stateless photo-to-calories). Validates the category. Cal AI had zero Indian food intelligence, zero context engine, zero learning loop. MFP bought a camera feature, not an intelligence engine.

SnapCal's position: context engine (Main Agent) + Indian food specialization + learning loop = moat nobody occupies. HealthifyMe (manual entry + dietitians) is the weakest incumbent. The question is execution.

---

## 6. Success Metrics

| Metric | Target |
|--------|--------|
| First-scan accuracy | >85% (measured by thumbs up/down) |
| Repeat-scan accuracy | >95% (with context enrichment) |
| Correction rate | <15% of meals need correction |
| Scan-to-log time | <10s first scan, <3s repeat confirm |
| Day 7 retention | >60% |
| Day 30 retention | >35% |
| Daily meals logged | >2/day avg for retained users |
| Briefing read rate | >50% of daily opens |
| Weekly summary share rate | >15% |
| Correction→Remember rate | >70% |
| Quick-confirm usage (day 7+) | >30% of meals |
