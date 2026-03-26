# SnapCal Beta Features Spec

## In Beta (Building Now)

### Core Product

| # | Feature | What It Does |
|---|---------|-------------|
| 1 | **Camera-first meal logging** | Open app → camera opens → snap → streaming analysis → one-tap confirm |
| 2 | **Streaming AI analysis** | Real-time text + tool indicators via WebSocket (already working) |
| 3 | **Button-based HITL** | [Mutton] [Chicken], [1] [2] [3] rotis, [Homemade] [Restaurant] — no typing |
| 4 | **Quick-log repeat meals** | "Your usual dal chawal ~750 kcal" → single tap confirm |
| 5 | **Dashboard** | Progress ring (calories), macro pills (P/C/F), today's meal cards |
| 6 | **AI onboarding Q&A** | Agent-driven: goal, body assessment, dietary preferences, regional food → personalized plan |
| 7 | **Weight prediction** | "At this plan, you'll reach X kg by Y date" (Mifflin-St Jeor + deficit) |
| 8 | **Basic diet plan** | Weekly meal plan based on preferences, region, calorie target |
| 9 | **Week history chart** | 7-day calorie bar chart, color coded (green/red vs target) |
| 10 | **Meal detail view** | Tap any meal → full item breakdown with macros |
| 11 | **Settings** | Calorie target, macro split (presets), regional cuisine, dietary preferences |
| 12 | **Auth** | Email + password, JWT, multi-user |
| 13 | **User + Coach roles** | `role` field in users table. Coach can see linked client meals |

### Distribution Features (built into v1)

| # | Feature | What It Does |
|---|---------|-------------|
| 14 | **Shareable result card** | After every meal log: 9:16 card with photo + calories + macros + app watermark. One-tap share |
| 15 | **Daily summary card** | End-of-day: total calories, meals logged, streak count. Share-ready |
| 16 | **WhatsApp share** | Deep link back to app on every share (result cards + daily summary) |
| 17 | **Streak counter** | Visible on dashboard + share cards. "Day 7 🔥" |
| 18 | **Celebration animation** | Confetti + haptic on every meal log. Duolingo-style dopamine hit |

### UX Details

| # | Feature | What It Does |
|---|---------|-------------|
| 19 | **Meal time auto-detect** | Before 11am = breakfast, 11am-3pm = lunch, 3-6pm = snack, 6pm+ = dinner |
| 20 | **Gallery upload** | Alternative to camera — pick from photo gallery |
| 21 | **Offline meal queue** | If no internet: save photo locally, analyze when connected |
| 22 | **Push: meal reminder** | "Had lunch? 📸" at 1:30 PM if no lunch logged (configurable) |
| 23 | **Push: daily summary** | 8 PM: "Today: 1,650 kcal. 350 under target." |

### Infrastructure

| # | Feature | What It Does |
|---|---------|-------------|
| 24 | **PostgreSQL** | Multi-user, concurrent-safe (follow zoopsai patterns) |
| 25 | **Redis + BullMQ** | Job queue for analysis requests, nutrition cache |
| 26 | **AWS EC2 deployment** | Server accessible to all 6 users |
| 27 | **Bedrock integration** | Use AWS credits for LLM calls instead of direct API billing |

---

## NOT in Beta (and why)

| Feature | Why Skipping | When |
|---------|-------------|------|
| **Recipe search with YouTube** | Nice but not core. Users need tracking first, recipes second. Adds complexity to agent tools. | Post-beta, after we see what users ask the agent for |
| **Supplement tracking** | Niche — only 2 of 6 beta users likely care. Simple to add later as a tool. | After beta, if users request it |
| **HealthKit / Google Fit sync** | Requires native module setup, Apple Health permissions, testing across devices. High effort for beta. | Post-beta. The step data auto-adjusting calories is valuable but not urgent for 6 users |
| **Hindi UI** | All 6 beta users speak English. Hindi is for scale (85% of Indian fitness audience). | Before public launch, not for beta |
| **Coach dashboard (full)** | The `role: coach` field is in the schema. But a full dashboard (client list, meal logs, target setting per client) is a separate UI. For beta, coach just uses the same app and can see linked client data. | After beta proves coach model works |
| **Accuracy comparison screen ("us vs HealthifyMe")** | Content marketing feature. Powerful for distribution but doesn't help 6 beta users. | Before influencer outreach, not for beta |
| **Referral code system** | Distribution mechanic. Useless with 6 users. | Before public launch |
| **Full meal history/calendar** | Week chart covers the immediate need. Full calendar with month view, day drill-down is polish. | Post-beta |
| **Detailed analytics/trends** | "Your protein is up 20% this month" — needs 30+ days of data to be meaningful. | 4-6 weeks after beta launch |
| **Export for coaches** | CSV/PDF export of client meal logs. Coach can just screenshot for now. | When coaches have 10+ clients |
| **Fasting mode** | Navratri/Ekadashi food rules. Important for scale, not for 6 users in beta. | Before next major festival |
| **Multi-language beyond English** | All 6 users speak English. | Before public launch |
| **Katori/piece units in UI** | The agent already understands "2 rotis, 1 katori dal" in conversation. A dedicated UI for portion units is polish. | Post-beta UX improvement |
| **Barcode scanning (packaged food)** | Not our differentiator. MyFitnessPal does this fine. Our edge is homemade Indian food. | Maybe never — or very late |

---

## UX Flow Summary

### First Open
```
Onboarding Q&A (agent-driven, 5-8 questions)
→ Goal, body assessment, food preferences
→ "Your plan: 1,800 kcal/day. Reach 75kg by August."
→ Dashboard
```

### Daily Use
```
Open app → Dashboard (progress ring, today's meals)
→ Tap 📸 → Camera opens instantly
→ Snap food → streaming analysis (3-5s first text)
→ HITL buttons if needed (0-2 questions)
→ [Confirm & Log] → celebration 🎉 → back to dashboard

OR (repeat meal):
→ Tap 📸 → snap → "Your usual dal chawal ~750 kcal" → [Confirm] → done in 3s
```

### Evening
```
Push: "Today: 1,650 kcal. 350 under target. Great job! 🎯"
→ Tap → see daily summary → share to WhatsApp
```

### Weekly
```
Open app → see 7-day chart
→ Agent insight: "You averaged 1,750 kcal this week. Protein was 10% below target."
```

---

## Screen Layouts

### Dashboard
```
┌─────────────────────────┐
│  SnapCal         ⚙️     │
│                          │
│      1,340               │
│    ━━━━━━━━━○            │  ← progress ring, 67% filled
│    of 2,000 kcal         │
│                          │
│  P: 45g  C: 180g  F: 32g│  ← three small macro pills
│                          │
│  Today's Meals           │
│  ┌──────────────────┐    │
│  │ 🕗 8:30 Breakfast │    │
│  │ Bhurji + bread    │    │
│  │              470 kcal│ │
│  └──────────────────┘    │
│  ┌──────────────────┐    │
│  │ 🕐 1:15 Lunch     │    │
│  │ Dal + rice + roti │    │
│  │              870 kcal│ │
│  └──────────────────┘    │
│                          │
│         📸 Log Meal      │  ← FAB, always visible
└─────────────────────────┘
```

### Log Meal (camera-first)
```
┌─────────────────────────┐
│  ← Log Meal              │
│                          │
│  ┌──────────────────┐    │
│  │                  │    │
│  │   Camera View    │    │  ← live camera, 60% of screen
│  │                  │    │
│  │       ◉          │    │  ← capture button
│  └──────────────────┘    │
│                          │
│  or choose from gallery  │  ← small text link
└─────────────────────────┘
```

### Streaming Analysis
```
┌─────────────────────────┐
│  ← Log Meal              │
│                          │
│  [photo thumbnail]       │
│                          │
│  🟠 Analyzing...         │
│                          │
│  I can see egg bhurji,   │  ← text streaming in real-time
│  2 rotis, aloo matar,   │
│  and a red chutney.      │
│                          │
│  ⟳ Looking up nutrition  │  ← tool pill, animated
│  ✓ Nutrition found       │  ← turns green when done
│                          │
│  Quick question:         │
│  Homemade or restaurant? │
│  [Homemade] [Restaurant] │  ← tappable buttons
└─────────────────────────┘
```

### Celebration
```
┌─────────────────────────┐
│                          │
│        🎉                │  ← confetti burst
│                          │
│    Logged! 870 kcal      │
│    P: 23g  C: 140g  F: 14g
│                          │
│    Today: 1,340 / 2,000  │
│    660 kcal remaining    │
│                          │
│    [Share] [Dashboard]   │
└─────────────────────────┘
```

---

## Tech Stack

- **Mobile**: Expo Managed + Dev Client
- **UI**: NativeWind v4 + React Native Reusables (shadcn pattern)
- **Camera**: expo-camera v14
- **Animations**: Reanimated 3 + Moti
- **Deployment**: EAS Build + TestFlight (iOS) + APK (Android)
- **Server**: NestJS + TypeORM + PostgreSQL (follow zoopsai/server patterns)
- **Queue**: Redis + BullMQ
- **Runtime**: Cortex agent loop (already built, 2,500 LOC)
- **Model**: GPT-5.4-mini default (configurable via env)
- **LLM Hosting**: AWS Bedrock (use $4K credits)
- **Server Hosting**: AWS EC2
