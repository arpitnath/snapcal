# SnapCal Beta Features Spec (v2 — Final)

## Design Philosophy

Nail ONE thing: **Photo → accurate Indian food calories → beautiful result → share.**

Inspired by Cal AI's UX: clean, light mode, photo-centric, minimal screens. The product demo IS the content. Every meal log creates a shareable moment.

Key principles:
- **Light mode** — food photos look better on white. Health-forward, premium feel.
- **Photo is the hero** — the food image stays prominent throughout camera → result → share flow
- **Labels on photo** — detected items float ON the image with calorie callouts
- **No typing** — button-based HITL, serving adjusters (- 1 +), one-tap confirm
- **Share everywhere** — every result screen has a prominent share button
- **Streaming feels alive** — text appears in real-time during analysis, items animate in one by one

---

## Screens

### 1. Home

```
┌─────────────────────────┐
│  SnapCal       🔥 7  ⚙️ │  ← logo + streak badge + settings
│                          │
│  Sun Mon Tue Wed Thu Fri │  ← week strip (color-coded: green=on track, red=over)
│   ○   ○   ●   ◉         │
│                          │
│  ┌──────────────────┐    │
│  │  1,340 /2,000    ○ │  │  ← calorie hero + circular progress ring
│  │  Calories eaten     │  │
│  └──────────────────┘    │
│                          │
│  ┌─────┐ ┌─────┐ ┌─────┐│  ← three macro rings
│  │P:45g│ │C:180│ │F:32g││
│  │/150g│ │/275g│ │/70g ││
│  └─────┘ └─────┘ └─────┘│
│                          │
│  Recently logged         │
│  ┌──────────────────┐    │
│  │[📷] Egg bhurji    │    │  ← meal card with photo thumb
│  │     + 2 bread     │    │
│  │     470 kcal 8:30am│   │
│  │  🍖25g 🌾43g 💧21g │   │  ← mini macro pills
│  └──────────────────┘    │
│                          │
│  🏠   📊   👤      [+]  │  ← bottom nav: Home, Progress, Profile + FAB
└─────────────────────────┘
```

Design: Light mode, white background, soft shadows, warm accent colors. Food photo thumbnails in meal cards. Circular progress rings (not bars).

### 2. Camera (Scan)

```
┌─────────────────────────┐
│  ✕     SnapCal      ?   │
│                          │
│  ┌──────────────────┐    │
│  │                  │    │
│  │   ┌─ ─ ─ ─ ┐    │    │  ← detection brackets on food
│  │   │  [food] │    │    │
│  │   └─ ─ ─ ─ ┘    │    │
│  │                  │    │
│  │                  │    │
│  └──────────────────┘    │
│                          │
│  [Scan Food] [Gallery]   │  ← two mode tabs
│                          │
│    ⚡     ◉     🖼️      │  ← flash, capture, gallery
└─────────────────────────┘
```

Full-screen camera. After capture, items appear as floating labels ON the photo with pointer lines (like Cal AI). Streaming analysis text appears at the bottom.

### 3. Result (Nutrition)

```
┌─────────────────────────┐
│  ←    Nutrition   📤  ⋯ │  ← back, share button, more options
│                          │
│  ┌──────────────────┐    │
│  │                  │    │
│  │  [FOOD PHOTO]    │    │  ← photo stays hero
│  │                  │    │
│  │  "Egg bhurji" ─────── │  ← labels float ON photo
│  │  "Roti ×2"   ─────── │
│  │  "Aloo matar" ─────── │
│  └──────────────────┘    │
│                          │
│  🕐 1:15 PM  Lunch       │
│  Dal chawal with bhurji  │  ← meal name
│                   - 1 +  │  ← serving adjuster
│                          │
│  🔥 Calories             │
│     870                  │  ← hero calorie number
│                          │
│  🍖 Protein  🌾 Carbs  💧 Fats│
│     23g       140g      14g │  ← macro pills
│                          │
│  Health Score  ████░░ 7/10│  ← gradient bar
│                          │
│  Ingredients        +Add │
│  Egg bhurji • 264 kcal   │  ← per-item breakdown
│  Roti ×2 • 252 kcal      │
│  Aloo matar • 280 kcal   │
│  Chutney • 58 kcal       │
│                          │
│  [✦ Fix Results] [Done]  │  ← two CTAs
└─────────────────────────┘
```

"Fix Results" opens HITL flow — button-based questions appear inline. "Done" logs the meal and shows celebration.

### 4. Celebration (after Done)

```
┌─────────────────────────┐
│                          │
│       🎉 confetti        │
│                          │
│    Logged! 870 kcal      │
│    P:23g  C:140g  F:14g  │
│                          │
│    Today: 1,340 / 2,000  │
│    660 kcal remaining    │
│                          │
│    [📤 Share]  [🏠 Home] │
└─────────────────────────┘
```

Confetti burst + haptic feedback. Share button generates 9:16 result card with app watermark. Home button returns to dashboard with updated totals.

### 5. Progress

```
┌─────────────────────────┐
│  Progress                │
│                          │
│  ┌───────┐ ┌───────────┐│
│  │Weight │ │ 🔥 Day 21  ││  ← weight card + streak
│  │72.5 kg│ │ Streak     ││
│  │Goal:70│ │ ○●●●○○○   ││
│  │[Log]  │ │            ││
│  └───────┘ └───────────┘│
│                          │
│  Weight Progress  80%    │
│  ┌──────────────────┐    │
│  │    📈 chart       │    │  ← line chart with tooltip
│  │                  │    │
│  └──────────────────┘    │
│  [90D] [6M] [1Y] [ALL]  │
│                          │
│  Weekly Nutrition        │
│  ┌──────────────────┐    │
│  │ P  C  F stacked  │    │  ← stacked bar per day
│  │ M  T  W  T  F  S │    │
│  └──────────────────┘    │
│                          │
│  Daily avg: 1,820 kcal   │
│                          │
│  🏠   📊   👤      [+]  │
└─────────────────────────┘
```

### 6. Profile / Settings

```
┌─────────────────────────┐
│  Profile                 │
│                          │
│  ┌──────────────────┐    │
│  │  [photo]  Arpit   │   │
│  │  Goal: Lose weight│   │
│  │  Target: 2,000 kcal│  │
│  └──────────────────┘    │
│                          │
│  Daily Calorie Target    │
│  [  2,000  ]             │
│                          │
│  Macro Split             │
│  [Balanced] [Hi-Pro] [LC]│
│  P: 30%  C: 40%  F: 30% │
│                          │
│  Regional Cuisine        │
│  [North Indian ▼]        │
│                          │
│  Cooking Style           │
│  [Homemade - moderate oil]│
│                          │
│  [Log Out]               │
└─────────────────────────┘
```

### 7. HITL Flow (inside Fix Results)

```
┌─────────────────────────┐
│  Fix Results             │
│                          │
│  Is this mutton or       │
│  chicken?                │
│  [Mutton] [Chicken]      │  ← tappable buttons
│                          │
│  How many rotis?         │
│  [1] [2] [3] [4]        │  ← number buttons
│                          │
│  Homemade or restaurant? │
│  [Homemade] [Restaurant] │
│                          │
│  [Update Results]        │  ← re-analyzes with answers
└─────────────────────────┘
```

### 8. Shareable Result Card (9:16)

```
┌─────────────────────────┐
│                          │
│  [FOOD PHOTO - large]    │
│                          │
│  ────────────────────    │
│  Egg bhurji + roti       │
│  + aloo matar            │
│                          │
│  🔥 870 kcal             │
│  🍖 23g  🌾 140g  💧 14g │
│                          │
│  Today: 1,340/2,000 kcal │
│  🔥 Day 7 streak         │
│                          │
│      snapcal.ai          │  ← app watermark
└─────────────────────────┘
```

One-tap share to WhatsApp, Instagram Stories, or save to gallery.

---

## Bottom Navigation

| Tab | Screen | Icon |
|-----|--------|------|
| Home | Dashboard | 🏠 |
| Progress | Weight + streaks + charts | 📊 |
| Profile | Settings + goals + preferences | 👤 |
| **FAB (+)** | Camera / Scan | Floating black circle |

Three tabs + floating action button. Clean, minimal.

---

## Beta Features (Final List)

### Core (must have)

| # | Feature | Cal AI Equivalent |
|---|---------|-------------------|
| 1 | Camera-first meal logging | Scanner screen |
| 2 | Streaming AI analysis with labels on photo | Detection brackets + labels |
| 3 | Nutrition result screen (photo hero + calories + macros + ingredients) | Nutrition screen |
| 4 | Button-based HITL via "Fix Results" | "Fix Results" button |
| 5 | Serving adjuster (- 1 +) | Same |
| 6 | Health score per meal | Health score bar |
| 7 | Home dashboard (calories + macros + meal list + streak) | Home screen |
| 8 | Week calendar strip (color-coded days) | Same |
| 9 | Quick-log repeat meals | N/A — our unique advantage |
| 10 | Auth (email + password) | N/A (Cal AI uses device-based) |
| 11 | Celebration animation on log | N/A — our addition |
| 12 | Settings (target, macros, region) | Profile screen |

### Distribution (built into v1)

| # | Feature | Cal AI Equivalent |
|---|---------|-------------------|
| 13 | Shareable 9:16 result card with watermark | Share button on nutrition screen |
| 14 | WhatsApp share with deep link | N/A — our India advantage |
| 15 | Daily summary card (share-ready) | N/A |
| 16 | Streak counter on dashboard + share cards | Streak badge |

### Progress (in beta)

| # | Feature | Cal AI Equivalent |
|---|---------|-------------------|
| 17 | Weight logging + chart | Progress screen |
| 18 | Weekly macro stacked bar chart | Nutritions section |
| 19 | Daily average calories | Same |
| 20 | Streak visualization (weekly checkmarks) | Day Streak badge |

### Post-Beta (not building now)

| Feature | Cal AI Has It? | When |
|---------|---------------|------|
| Groups / social feed | Yes ("Grow with friends") | After beta — maps to our coach model |
| Before/after photo comparison | Yes ("Watch the change") | After beta — needs 30+ days of data |
| AI onboarding Q&A + diet plan | No | After core loop is validated |
| Recipe search | No | After users ask for it |
| Push notifications | No (in current screenshots) | After beta retention data |
| Supplement tracking | No | After beta |
| HealthKit/Google Fit sync | Partial | After beta |
| Hindi UI | No | Before public launch |
| Coach dashboard | No | After beta proves coach model |
| Barcode scanning | Yes | Low priority — not our differentiator |

---

## Design System

| Element | Value |
|---------|-------|
| Mode | Light (white background, soft shadows) |
| Background | #FFFFFF |
| Card background | #F8F9FA (light gray) |
| Card shadow | 0 2px 8px rgba(0,0,0,0.08) |
| Primary text | #1A1A1A (near black) |
| Secondary text | #6B7280 (gray) |
| Accent (calories) | #FF5A2D (warm orange) |
| Protein | #EF4444 (red) |
| Carbs | #D97706 (amber) |
| Fat | #3B82F6 (blue) |
| Success/streak | #22C55E (green) |
| Warning/over target | #EF4444 (red) |
| Border radius | 16px cards, 12px buttons, 999px pills |
| Font | System default (SF Pro on iOS, Roboto on Android) |

---

## Tech Stack

- **Mobile**: Expo Managed + Dev Client
- **UI**: NativeWind v4 + React Native Reusables (shadcn pattern)
- **Camera**: expo-camera v14
- **Animations**: Reanimated 3 + Moti
- **Charts**: victory-native or react-native-chart-kit
- **Deployment**: EAS Build + TestFlight (iOS) + APK (Android)
- **Server**: NestJS + TypeORM + PostgreSQL
- **Queue**: Redis + BullMQ
- **Runtime**: Cortex agent loop (2,500 LOC)
- **Model**: GPT-5.4-mini default (configurable)
- **LLM Hosting**: Direct API initially, AWS Bedrock later
- **Server Hosting**: AWS EC2

---

## Build Phases

**Phase 1 (Day 1): Server Infrastructure**
- PostgreSQL + TypeORM setup (follow zoopsai/server patterns)
- Auth (register, login, JWT)
- User + Coach roles
- Migrate tool queries from SQLite to PostgreSQL with user_id
- Redis + BullMQ for job queue

**Phase 2 (Day 2): Expo Mobile App — Core Loop**
- Expo scaffold + NativeWind + React Native Reusables
- Camera screen (full-screen, capture button)
- Result screen (photo hero + labels + calories + macros + ingredients)
- Button-based HITL ("Fix Results")
- Serving adjuster
- Health score
- Celebration animation
- Auth screens (login, register)

**Phase 3 (Day 3): Dashboard + Progress**
- Home screen (calorie ring + macros + week strip + meal cards + streak)
- Quick-log for repeat meals
- Progress screen (weight chart + streak + weekly macros)
- Settings / Profile screen
- Meal time auto-detect

**Phase 4 (Day 4): Distribution + Polish**
- Shareable 9:16 result card with watermark
- WhatsApp share with deep link
- Daily summary card
- Gallery upload
- Light mode polish + animations
- Bedrock migration (if access approved)

**Phase 5 (Day 5): Deploy + Beta Launch**
- Deploy server to EC2
- EAS Build for iOS + Android
- TestFlight for 5 iOS users
- APK for 1 Android user
- Smoke test with all 6 users

---

## Competitive Positioning

| Feature | Cal AI | HealthifyMe | Reshape | Mealo | **SnapCal** |
|---------|--------|------------|---------|-------|-------------|
| Photo → calories | ✅ | ✅ (60-70%) | ✅ | ✅ (inaccurate portions) | ✅ (85-95% Indian food) |
| Indian food accuracy | ❌ | Partial | Unknown | Claims yes | ✅ IFCT+INDB backed |
| Learning memory | ❌ | ❌ | ❌ | ❌ | ✅ Vessels, meals, defaults |
| Regional cuisine detection | ❌ | ❌ | ❌ | ❌ | ✅ Visual cues |
| Cooking method adjustments | ❌ | ❌ | ❌ | ❌ | ✅ Tadka, ghee, restaurant |
| AI coach | ❌ | Ria (scripted) | Fio | AI coaches | ✅ Agent-based (post-beta) |
| Coach B2B2C model | ❌ | Premium only | ❌ | ❌ | ✅ Built-in |
| Social/groups | ✅ | ❌ | ❌ | ❌ | Post-beta |
| Before/after | ✅ | ❌ | ❌ | ❌ | Post-beta |
| WhatsApp share | ❌ | ❌ | ❌ | ❌ | ✅ India-first |
| Streaming analysis | ❌ | ❌ | ❌ | ❌ | ✅ Real-time |
| Price (India) | ~₹250/mo | ₹999/mo | ₹249/mo | Unknown | TBD |
