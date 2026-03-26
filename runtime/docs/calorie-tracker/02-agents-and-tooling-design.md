# Agents & Tooling — System Design for Calorie Tracker

This document describes how OpenClaw's agent and tool systems work, mapped specifically to the Indian food calorie tracking use case. No code — pure architecture and design.

---

## 1. How Agents Work in OpenClaw

An agent is a **configurable AI persona** with its own model, tools, memory, workspace, and conversation history. Multiple agents can coexist in one gateway, each handling different tasks.

### 1.1 Agent Anatomy

```
┌─────────────────────────────────────────────────────────────────┐
│                        Agent: "calorie-tracker"                  │
│                                                                 │
│  ┌─────────────┐  ┌─────────────┐  ┌──────────────────────┐   │
│  │  Identity    │  │  Model      │  │  Workspace           │   │
│  │             │  │             │  │                      │   │
│  │  Name       │  │  Primary:   │  │  ~/calorie-tracker/  │   │
│  │  Emoji      │  │  Sonnet 4.6 │  │  ├── IDENTITY.md     │   │
│  │  Avatar     │  │             │  │  ├── SKILL.md        │   │
│  │  Persona    │  │  Fallback:  │  │  ├── sessions/       │   │
│  │             │  │  Opus 4.6   │  │  └── data/           │   │
│  └─────────────┘  └─────────────┘  └──────────────────────┘   │
│                                                                 │
│  ┌─────────────┐  ┌─────────────┐  ┌──────────────────────┐   │
│  │  Tools      │  │  Skills     │  │  Bindings            │   │
│  │             │  │             │  │                      │   │
│  │  log_meal   │  │  System     │  │  Route messages from │   │
│  │  nutrition  │  │  prompt     │  │  specific channels/  │   │
│  │  _lookup    │  │  fragments  │  │  peers to this agent │   │
│  │  daily      │  │  loaded     │  │                      │   │
│  │  _summary   │  │  from       │  │  e.g., "all messages │   │
│  │  my_meals   │  │  SKILL.md   │  │  from RN app go to   │   │
│  │             │  │  files      │  │  calorie-tracker"    │   │
│  └─────────────┘  └─────────────┘  └──────────────────────┘   │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  Session History (per conversation)                      │   │
│  │                                                         │   │
│  │  JSONL files: one message per line                      │   │
│  │  Includes: role, text, images, tool calls, tool results │   │
│  │  Carries full context across conversation turns         │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 1.2 Agent Configuration Model

Agents are configured in `~/.openclaw/config.json`:

```
agents:
  ├── defaults                   ── Shared defaults for all agents
  │   ├── model                  ── Default model (fallback)
  │   ├── workspace              ── Default workspace path
  │   ├── thinkingDefault        ── Thinking level
  │   └── ...
  │
  └── list[]                     ── Individual agent definitions
      └── calorie-tracker
          ├── id                 ── "calorie-tracker"
          ├── name               ── "Calorie Tracker"
          ├── model
          │   ├── primary        ── "anthropic/claude-sonnet-4-6"
          │   └── fallbacks      ── ["anthropic/claude-opus-4-6"]
          ├── workspace          ── "~/calorie-tracker"
          ├── identity
          │   ├── name           ── "NutriClaw"
          │   └── emoji          ── (food-related)
          ├── tools
          │   ├── allow          ── ["log_meal", "nutrition_lookup",
          │   │                       "daily_summary", "my_meals"]
          │   └── deny           ── (optional: block tools not needed)
          ├── skills             ── ["calorie-tracking"]
          └── bindings           ── (route RN app messages here)
```

### 1.3 System Prompt Composition

The system prompt is what tells the LLM "who you are and what you can do." It's dynamically built at each agent run:

```
System Prompt Assembly
        │
        ├── 1. Identity
        │      "You are NutriClaw, an Indian food calorie tracking agent..."
        │
        ├── 2. Tool Descriptions
        │      "You have these tools available:
        │       - log_meal: Analyze a food photo and log the meal...
        │       - nutrition_lookup: Query Indian food nutrition data...
        │       - daily_summary: Show today's calorie totals...
        │       - my_meals: Access user's food memory and preferences..."
        │
        ├── 3. Skills Section
        │      Loaded from SKILL.md files in workspace
        │      (Indian food knowledge, portion estimation rules,
        │       HITL question strategy, cooking method adjustments)
        │
        ├── 4. Memory Guidance
        │      How to use the memory/recall tools
        │
        ├── 5. Runtime Info
        │      Date, timezone, host info
        │
        └── 6. Bootstrap Context
             BOOTSTRAP.md or other workspace files
             (Could contain: calorie targets, dietary preferences,
              regional cuisine context)
```

The key insight: **the SKILL.md files in the agent's workspace are where domain knowledge lives.** This is where you'd put Indian food expertise, portion estimation rules, HITL question strategy, cooking method calorie adjustments, etc. The LLM reads these as part of its system prompt.

---

## 2. How Tools Work in OpenClaw

Tools are functions the LLM can call during a conversation. The LLM decides when to call which tool based on the conversation context.

### 2.1 Tool Lifecycle

```
┌──────────────────────────────────────────────────────────────┐
│                     TOOL LIFECYCLE                            │
│                                                              │
│  REGISTRATION (at gateway boot)                              │
│  ┌────────────────────────────────────┐                      │
│  │ Plugin's register(api) called      │                      │
│  │         │                          │                      │
│  │         ▼                          │                      │
│  │ api.registerTool(toolFactory)      │                      │
│  │         │                          │                      │
│  │         ▼                          │                      │
│  │ Tool factory stored in registry    │                      │
│  │ (NOT instantiated yet — lazy)      │                      │
│  └────────────────────────────────────┘                      │
│                                                              │
│  INSTANTIATION (at agent run start)                          │
│  ┌────────────────────────────────────┐                      │
│  │ Agent run begins                   │                      │
│  │         │                          │                      │
│  │         ▼                          │                      │
│  │ resolvePluginTools() called        │                      │
│  │         │                          │                      │
│  │         ▼                          │                      │
│  │ Each tool factory executed with    │                      │
│  │ context: config, workspaceDir,     │                      │
│  │ agentId, sessionKey, channelInfo   │                      │
│  │         │                          │                      │
│  │         ▼                          │                      │
│  │ Concrete tool instances returned   │                      │
│  │ (with execute functions bound      │                      │
│  │  to the current agent context)     │                      │
│  └────────────────────────────────────┘                      │
│                                                              │
│  INVOCATION (during conversation)                            │
│  ┌────────────────────────────────────┐                      │
│  │ LLM produces tool_use block        │                      │
│  │ { name: "log_meal",               │                      │
│  │   input: { ... } }               │                      │
│  │         │                          │                      │
│  │         ▼                          │                      │
│  │ Parameters validated against       │                      │
│  │ tool's TypeBox schema              │                      │
│  │         │                          │                      │
│  │         ▼                          │                      │
│  │ tool.execute(callId, params)       │                      │
│  │         │                          │                      │
│  │         ▼                          │                      │
│  │ Result returned to LLM as          │                      │
│  │ tool_result content block          │                      │
│  └────────────────────────────────────┘                      │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

### 2.2 Tool Definition Shape

Every tool has:

```
Tool
├── name          ── Unique identifier (snake_case)
├── label         ── Human-readable name
├── description   ── What the tool does (LLM reads this to decide when to use it)
├── parameters    ── Input schema (TypeBox — defines what params the tool accepts)
└── execute()     ── The function that runs when the tool is called
                     Receives: toolCallId, validated params
                     Returns: content blocks (text/JSON) + metadata
```

### 2.3 Tool Context

When a tool factory is instantiated, it receives context about the current agent run:

```
PluginToolContext
├── config         ── Full OpenClaw config (read-only)
├── workspaceDir   ── Agent's workspace directory
├── agentDir       ── Agent's config/metadata directory
├── agentId        ── Current agent ID
├── sessionKey     ── Current session key
├── sessionId      ── Ephemeral session UUID
├── messageChannel ── Which channel the message came from
├── requesterSenderId ── Who sent the message
└── senderIsOwner  ── Is the sender an authorized owner?
```

Plus access to the Plugin API:

```
PluginApi (via closure)
├── config         ── Configuration access
├── pluginConfig   ── Plugin-specific config
├── runtime        ── Full plugin runtime
│   ├── subagent.run()  ── Spawn sub-agent turns
│   ├── media.*         ── Media processing
│   ├── channel.*       ── Channel dispatch
│   └── state.*         ── State management
└── logger         ── Structured logging
```

**Key point for calorie tracker**: Tools can access the local filesystem, network, SQLite databases, npm packages — anything a Node.js process can do. There are no sandbox restrictions for personal-use tools.

---

## 3. The 4 Calorie Tracker Tools — Architecture

### 3.1 Tool Interaction Map

```
┌────────────────────────────────────────────────────────────────────┐
│                    AGENT CONVERSATION LOOP                          │
│                                                                    │
│  User sends photo ──► LLM sees image + system prompt               │
│                              │                                     │
│         ┌────────────────────┼───────────────────┐                 │
│         │                    │                   │                 │
│         ▼                    ▼                   ▼                 │
│  ┌─────────────┐   ┌──────────────┐   ┌──────────────┐           │
│  │  my_meals   │   │  nutrition   │   │  log_meal    │           │
│  │  (read)     │   │  _lookup     │   │  (write)     │           │
│  │             │   │              │   │              │           │
│  │  "Is this   │   │  "What are   │   │  "Store this │           │
│  │   a known   │   │   the macros │   │   meal with  │           │
│  │   meal?"    │   │   for X?"    │   │   all data"  │           │
│  │             │   │              │   │              │           │
│  └──────┬──────┘   └──────┬───────┘   └──────┬───────┘           │
│         │                 │                  │                    │
│         ▼                 ▼                  ▼                    │
│  ┌────────────────────────────────────────────────────────┐       │
│  │                     SQLite Database                     │       │
│  │                                                        │       │
│  │  meals       preferences    vessels    custom_recipes  │       │
│  │  daily_log   nutrition_cache                           │       │
│  └────────────────────────────────────────────────────────┘       │
│         │                 │                                       │
│         ▼                 ▼                                       │
│  ┌─────────────┐   ┌──────────────┐                              │
│  │  IFCT 2017  │   │  INDB        │                              │
│  │  (npm pkg)  │   │  (converted  │                              │
│  │  542 raw    │   │   to SQLite) │                              │
│  │  ingredients│   │  1014 recipes │                              │
│  └─────────────┘   └──────────────┘                              │
│                                                                    │
│                    ┌──────────────┐                                │
│                    │ daily_summary│                                │
│                    │              │                                │
│                    │ "What did I  │                                │
│                    │  eat today?" │                                │
│                    └──────────────┘                                │
│                                                                    │
└────────────────────────────────────────────────────────────────────┘
```

### 3.2 Tool: log_meal

**Purpose**: The primary meal logging tool. The LLM calls this after it has analyzed the photo, asked HITL questions (if needed), and calculated nutrition.

```
┌──────────────────────────────────────────────────────────────┐
│                         log_meal                              │
│                                                              │
│  Input (from LLM):                                          │
│  ├── items[]                                                │
│  │   ├── name          ("dal tadka")                        │
│  │   ├── quantity_g     (200)                               │
│  │   ├── calories       (180)                               │
│  │   ├── protein_g      (8)                                 │
│  │   ├── carbs_g        (24)                                │
│  │   ├── fat_g          (6)                                 │
│  │   └── cooking_method ("tadka with 1 tsp ghee")           │
│  ├── meal_type          ("lunch")                           │
│  ├── meal_context       ("homemade")                        │
│  ├── confidence_score   (0.92)                              │
│  └── photo_ref          (file path of the image)            │
│                                                              │
│  Process:                                                    │
│  1. Write meal record to SQLite meals table                  │
│  2. Update daily_log running totals                          │
│  3. Update my_meals patterns (if new meal or vessel seen)    │
│  4. Return confirmation with itemized breakdown              │
│                                                              │
│  Output (to LLM):                                           │
│  ├── status: "logged"                                       │
│  ├── meal_id                                                │
│  ├── total_calories                                         │
│  ├── daily_totals (running total for today)                 │
│  └── remaining_budget                                       │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

### 3.3 Tool: nutrition_lookup

**Purpose**: Query nutrition data for specific food items. The LLM calls this to get accurate calorie/macro numbers.

```
┌──────────────────────────────────────────────────────────────┐
│                      nutrition_lookup                         │
│                                                              │
│  Input (from LLM):                                          │
│  ├── food_name         ("toor dal")                         │
│  ├── quantity_g         (200)                               │
│  ├── cooking_method     ("pressure cooked with tadka")      │
│  └── context           ("homemade")                         │
│                                                              │
│  Lookup Cascade:                                             │
│                                                              │
│  ┌────────────────────────────────────────────────────┐      │
│  │  1. User's Custom Recipes (SQLite)                 │      │
│  │     "Does the user have their own toor dal recipe?"│      │
│  │     If YES → use that (most accurate)              │      │
│  └──────────────────┬─────────────────────────────────┘      │
│                     │ MISS                                   │
│                     ▼                                        │
│  ┌────────────────────────────────────────────────────┐      │
│  │  2. INDB Recipe Database (1014 recipes)            │      │
│  │     "Is there a matching cooked recipe?"           │      │
│  │     If YES → use per-serving or per-100g values    │      │
│  └──────────────────┬─────────────────────────────────┘      │
│                     │ MISS                                   │
│                     ▼                                        │
│  ┌────────────────────────────────────────────────────┐      │
│  │  3. IFCT 2017 Raw Ingredients (542 items)          │      │
│  │     "What are the raw ingredient nutrients?"       │      │
│  │     If YES → apply cooking method adjustments      │      │
│  └──────────────────┬─────────────────────────────────┘      │
│                     │ MISS                                   │
│                     ▼                                        │
│  ┌────────────────────────────────────────────────────┐      │
│  │  4. LLM's Own Knowledge                            │      │
│  │     Fall back to the model's training data         │      │
│  │     (least accurate, but always available)         │      │
│  └────────────────────────────────────────────────────┘      │
│                                                              │
│  Cooking Method Adjustments (applied to raw ingredients):    │
│  ┌──────────────────────────────────────────────────────┐    │
│  │  Boiled/steamed      → base value                    │    │
│  │  Light tadka (1 tsp) → +40-45 kcal                   │    │
│  │  Medium fry (1 tbsp) → +120 kcal                     │    │
│  │  Deep fried           → +60% of base                  │    │
│  │  Cream/butter gravy  → +80-100 kcal/serving          │    │
│  │  Restaurant style    → +30-50% over homemade         │    │
│  │  Ghee on roti        → +45 kcal/roti                 │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                              │
│  Output (to LLM):                                           │
│  ├── food_name                                              │
│  ├── source ("INDB" / "IFCT" / "custom" / "estimated")     │
│  ├── per_100g: { calories, protein, carbs, fat }            │
│  ├── for_quantity: { calories, protein, carbs, fat }        │
│  ├── cooking_adjustment_applied                             │
│  └── micronutrients (if available)                          │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

### 3.4 Tool: daily_summary

**Purpose**: Show daily/weekly nutrition totals.

```
┌──────────────────────────────────────────────────────────────┐
│                       daily_summary                          │
│                                                              │
│  Input (from LLM):                                          │
│  ├── date              (defaults to today)                  │
│  └── include_weekly    (optional: last 7 days trend)        │
│                                                              │
│  Process:                                                    │
│  1. Query SQLite for all meals on the given date            │
│  2. Sum calories, protein, carbs, fat                       │
│  3. Compare against daily target (from user preferences)    │
│  4. Optionally compute 7-day trend                          │
│                                                              │
│  Output (to LLM):                                           │
│  ├── date                                                   │
│  ├── meals[]                                                │
│  │   ├── meal_type, time, items, total_calories             │
│  ├── daily_totals                                           │
│  │   ├── calories, protein_g, carbs_g, fat_g                │
│  ├── target                                                 │
│  │   ├── calories, protein_g, carbs_g, fat_g                │
│  ├── remaining                                              │
│  │   ├── calories, protein_g, carbs_g, fat_g                │
│  ├── macro_split_pct                                        │
│  │   ├── protein_pct, carbs_pct, fat_pct                    │
│  └── weekly_trend (if requested)                            │
│      ├── avg_daily_calories                                 │
│      ├── days_on_target                                     │
│      └── daily_breakdown[]                                  │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

### 3.5 Tool: my_meals (Learning Layer)

**Purpose**: The personal memory layer. Stores and retrieves learned patterns about the user's food habits.

```
┌──────────────────────────────────────────────────────────────┐
│                         my_meals                             │
│                                                              │
│  This tool has two modes: READ and WRITE                     │
│                                                              │
│  ══════════════════════════════════════════════════           │
│  READ MODE — "What do I know about this user?"               │
│  ══════════════════════════════════════════════════           │
│                                                              │
│  Input:                                                      │
│  ├── action: "lookup"                                       │
│  └── query: "black ceramic plate" / "morning breakfast"     │
│             / "usual dal" / "vessels"                        │
│                                                              │
│  What it searches across:                                    │
│                                                              │
│  ┌────────────────────────────────────┐                      │
│  │  Vessels                           │                      │
│  │  ├── "black ceramic plate = 10in"  │                      │
│  │  ├── "brass katori = 200ml"        │                      │
│  │  ├── "steel thali = 12in, 6 comps" │                      │
│  │  └── "white enamel bowl = 9in"     │                      │
│  └────────────────────────────────────┘                      │
│  ┌────────────────────────────────────┐                      │
│  │  Common Meals                      │                      │
│  │  ├── "weekday breakfast:            │                      │
│  │  │    egg bhurji 3 eggs + 2 bread   │                      │
│  │  │    = 450 kcal"                   │                      │
│  │  ├── "usual lunch:                  │                      │
│  │  │    dal + rice + sabzi + 2 roti   │                      │
│  │  │    = 750 kcal"                   │                      │
│  │  └── ...                            │                      │
│  └────────────────────────────────────┘                      │
│  ┌────────────────────────────────────┐                      │
│  │  Cooking Defaults                  │                      │
│  │  ├── "homemade dal = 1 tsp ghee"   │                      │
│  │  ├── "rotis = plain, no ghee"      │                      │
│  │  ├── "cooking oil = mustard oil"   │                      │
│  │  └── "bhurji = 3 eggs, 1 tsp oil"  │                      │
│  └────────────────────────────────────┘                      │
│  ┌────────────────────────────────────┐                      │
│  │  Dietary Profile                   │                      │
│  │  ├── "regional: Assamese/NE India" │                      │
│  │  ├── "non-vegetarian"              │                      │
│  │  ├── "calorie target: 2000 kcal"   │                      │
│  │  └── "prefers homemade"            │                      │
│  └────────────────────────────────────┘                      │
│                                                              │
│  Output: matched preferences, known patterns, defaults       │
│                                                              │
│  ══════════════════════════════════════════════════           │
│  WRITE MODE — "I learned something new about the user"       │
│  ══════════════════════════════════════════════════           │
│                                                              │
│  Input:                                                      │
│  ├── action: "learn"                                        │
│  ├── category: "vessel" / "meal" / "cooking" / "dietary"    │
│  └── data: { ... learned information ... }                  │
│                                                              │
│  Process:                                                    │
│  1. Check if this updates an existing entry                  │
│  2. Store/update in SQLite preferences tables                │
│  3. Return confirmation                                      │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

---

## 4. The Complete Meal Logging Flow

This is the end-to-end sequence when a user sends a food photo.

### 4.1 Cold Start Flow (Week 1 — No Learned Patterns)

```
User sends photo of dal chawal + mutton curry via RN app
        │
        ▼
┌─────────────────────────────────────────────────────────────────┐
│  RN App → NestJS Backend → OpenClaw Gateway (WebSocket)        │
│  Image uploaded and forwarded as part of agent.run request      │
└────────────────────────────────┬────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│  AGENT TURN 1 — Vision Analysis                                 │
│                                                                 │
│  LLM receives: system prompt + photo (as ImageContent block)    │
│                                                                 │
│  LLM internally analyzes:                                       │
│  ├── Items: rice, dal tadka, dark meat curry, onion, lime       │
│  ├── Vessels: brass/kansa thali (~11in), brass katori (~200ml)  │
│  ├── Portions: rice ~250-300g, dal ~180ml bowl, meat 3-4 pieces │
│  ├── Style: homemade, North Indian, dal has visible tadka       │
│  ├── Confidence: 85-90% on items, 70% on meat type             │
│                                                                 │
│  LLM calls tool: my_meals (READ)                                │
│  ├── query: "brass thali", "dal chawal"                         │
│  └── result: no matches (cold start — empty memory)             │
│                                                                 │
│  LLM decides: confidence on meat type is below threshold        │
│  LLM responds with HITL questions:                              │
│  "I see dal tadka, rice, and a meat curry. Two questions:       │
│   1. Is the meat mutton or chicken?                             │
│   2. How much rice — full plate or half?"                       │
│                                                                 │
└────────────────────────────────┬────────────────────────────────┘
                                 │
                                 ▼
                    User replies: "Mutton, full plate"
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│  AGENT TURN 2 — Nutrition Calculation + Logging                 │
│                                                                 │
│  LLM calls tool: nutrition_lookup                               │
│  ├── food: "toor dal tadka", 180g, homemade, tadka              │
│  └── result: 156 kcal, 9g protein, 22g carbs, 4g fat           │
│                                                                 │
│  LLM calls tool: nutrition_lookup                               │
│  ├── food: "steamed basmati rice", 300g, plain                  │
│  └── result: 390 kcal, 7g protein, 86g carbs, 0.5g fat         │
│                                                                 │
│  LLM calls tool: nutrition_lookup                               │
│  ├── food: "mutton curry (kosha/bhuna)", 150g, homemade         │
│  └── result: 210 kcal, 18g protein, 4g carbs, 14g fat          │
│                                                                 │
│  LLM calls tool: log_meal                                       │
│  ├── items: [dal, rice, mutton, onion, lime]                    │
│  ├── total: ~770 kcal                                           │
│  ├── meal_type: "lunch"                                         │
│  ├── confidence: 0.95 (post-HITL)                               │
│  └── result: logged, daily total = 1200 kcal, 800 remaining    │
│                                                                 │
│  LLM calls tool: my_meals (WRITE)                               │
│  ├── learn vessel: "brass kansa thali ~11in"                    │
│  ├── learn vessel: "brass katori ~200ml"                        │
│  ├── learn meal: "dal chawal + mutton, ~770 kcal"               │
│  └── learn cooking: "dal = homemade, 1 tsp ghee tadka"          │
│                                                                 │
│  LLM responds:                                                  │
│  "Logged: 770 kcal | P: 34g | C: 112g | F: 19g                │
│   Today's total: 1,200 kcal (800 remaining)"                   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 4.2 Learned Flow (Week 3+ — Patterns Known)

```
User sends photo of same dal chawal + mutton
        │
        ▼
┌─────────────────────────────────────────────────────────────────┐
│  AGENT TURN 1 — Recognition + Confirmation                      │
│                                                                 │
│  LLM receives: photo + system prompt                            │
│                                                                 │
│  LLM calls tool: my_meals (READ)                                │
│  ├── query: photo context → "brass thali, dal, rice, meat"      │
│  └── result: MATCH FOUND                                        │
│      ├── known vessel: brass kansa thali (11in)                 │
│      ├── known meal: "dal chawal + mutton ~770 kcal"            │
│      ├── known cooking: "dal = 1 tsp ghee tadka"               │
│      └── match confidence: 90%+                                 │
│                                                                 │
│  LLM decides: high confidence, known pattern                    │
│  LLM responds (NO HITL questions needed):                       │
│  "Looks like your usual dal chawal with mutton. ~770 kcal.     │
│   Confirm or any changes?"                                     │
│                                                                 │
└────────────────────────────────┬────────────────────────────────┘
                                 │
                                 ▼
                    User replies: "Confirm" (or just a thumbs up)
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│  AGENT TURN 2 — Quick Log                                       │
│                                                                 │
│  LLM calls tool: log_meal (with cached nutrition data)          │
│  └── result: logged, daily total updated                        │
│                                                                 │
│  LLM responds:                                                  │
│  "Logged. Today: 1,180 kcal (820 remaining)"                   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 4.3 Learning Progression

```
HITL Questions Over Time
━━━━━━━━━━━━━━━━━━━━━━━

Day 1-3:    ████████████████  3-4 questions per meal
            (Learning vessels, cooking style, common items)

Day 4-7:    ██████████        1-2 questions per meal
            (Known vessels, some meals recognized)

Day 8-14:   █████             0-1 questions per meal
            (Most regular meals are one-tap confirms)

Day 15+:    ██                Occasional questions only
            (New dishes, restaurants, unfamiliar items)


What the agent learns:                When it stops asking:
─────────────────────                 ────────────────────
Vessel dimensions                  →  After 2-3 sightings
Roti size from plate reference     →  After first calibration
Cooking oil type                   →  After first mention
Default ghee on roti: yes/no       →  After first mention
Egg count in bhurji                →  After 2-3 meals
Common meal composition            →  After 3-5 occurrences
Restaurant vs homemade patterns    →  After venue context learned
Regional cuisine preference        →  After first identification
```

---

## 5. Data Architecture

### 5.1 SQLite Schema (Conceptual)

```
┌─────────────────────────────────────────────────────────────────┐
│                        SQLite Database                           │
│                    ~/.openclaw/data/meals.db                     │
│                                                                 │
│  ┌─────────────────────┐     ┌──────────────────────┐          │
│  │  meals               │     │  meal_items           │          │
│  │                     │     │                      │          │
│  │  meal_id (PK)       │──┐  │  item_id (PK)        │          │
│  │  date               │  │  │  meal_id (FK)        │──────┐   │
│  │  meal_type          │  │  │  food_name           │      │   │
│  │  photo_ref          │  └──│  quantity_g           │      │   │
│  │  total_calories     │     │  calories             │      │   │
│  │  total_protein      │     │  protein_g            │      │   │
│  │  total_carbs        │     │  carbs_g              │      │   │
│  │  total_fat          │     │  fat_g                │      │   │
│  │  confidence         │     │  cooking_method       │      │   │
│  │  context            │     │  nutrition_source     │      │   │
│  │  created_at         │     └──────────────────────┘      │   │
│  └─────────────────────┘                                    │   │
│                                                             │   │
│  ┌─────────────────────┐     ┌──────────────────────┐      │   │
│  │  vessels             │     │  cooking_defaults     │      │   │
│  │                     │     │                      │      │   │
│  │  vessel_id (PK)     │     │  default_id (PK)     │      │   │
│  │  description        │     │  category            │      │   │
│  │  type               │     │  key                 │      │   │
│  │  size_inches/ml     │     │  value               │      │   │
│  │  typical_portion_g  │     │  learned_from_meal   │──────┘   │
│  │  first_seen_meal    │     │  confidence          │          │
│  │  sighting_count     │     │  updated_at          │          │
│  └─────────────────────┘     └──────────────────────┘          │
│                                                                 │
│  ┌─────────────────────┐     ┌──────────────────────┐          │
│  │  common_meals        │     │  custom_recipes       │          │
│  │                     │     │                      │          │
│  │  pattern_id (PK)    │     │  recipe_id (PK)      │          │
│  │  name               │     │  name                │          │
│  │  items_json         │     │  regional_names      │          │
│  │  avg_calories       │     │  ingredients_json    │          │
│  │  typical_vessel     │     │  calories_per_100g   │          │
│  │  meal_type          │     │  calories_per_serving│          │
│  │  occurrence_count   │     │  protein_per_100g    │          │
│  │  last_logged        │     │  carbs_per_100g      │          │
│  │  match_confidence   │     │  fat_per_100g        │          │
│  └─────────────────────┘     │  serving_size_g      │          │
│                               │  cooking_method      │          │
│  ┌─────────────────────┐     │  source              │          │
│  │  dietary_profile     │     └──────────────────────┘          │
│  │                     │                                       │
│  │  key (PK)           │     ┌──────────────────────┐          │
│  │  value              │     │  nutrition_ref        │          │
│  │  updated_at         │     │  (IFCT + INDB cache) │          │
│  │                     │     │                      │          │
│  │  Keys:              │     │  ref_id (PK)         │          │
│  │  - calorie_target   │     │  food_name           │          │
│  │  - regional_pref    │     │  source (IFCT/INDB)  │          │
│  │  - diet_type        │     │  data_json           │          │
│  │  - default_oil      │     │  last_accessed       │          │
│  └─────────────────────┘     └──────────────────────┘          │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 5.2 Nutrition Data Stack

```
┌─────────────────────────────────────────────────────────────────┐
│                    NUTRITION DATA LAYERS                         │
│                                                                 │
│  Priority 1 (Most Trusted)                                      │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  User's Custom Recipes (custom_recipes table)            │   │
│  │                                                         │   │
│  │  Built over time from:                                   │   │
│  │  - Manual entries ("my rajma = 180 kcal/serving")        │   │
│  │  - Corrections to agent estimates                        │   │
│  │  - Frequently logged meals with stable nutrition          │   │
│  │                                                         │   │
│  │  Starts empty. Grows with usage.                         │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Priority 2 (Academic — Cooked Recipes)                         │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  INDB — Indian Nutrient Databank                         │   │
│  │                                                         │   │
│  │  1,014 cooked Indian recipes                             │   │
│  │  41 nutrients per recipe                                 │   │
│  │  Per 100g AND per serving values                         │   │
│  │  USDA retention factors applied for cooking losses       │   │
│  │                                                         │   │
│  │  Source: Anuvaad_INDB_2024.11.xlsx → converted to SQLite │   │
│  │  License: Open access                                    │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Priority 3 (Scientific — Raw Ingredients)                      │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  IFCT 2017 — Indian Food Composition Tables              │   │
│  │                                                         │   │
│  │  542 raw Indian food ingredients                         │   │
│  │  151 nutrient components per food                        │   │
│  │  Measured data from 6 Indian regions                     │   │
│  │                                                         │   │
│  │  Source: npm package (ifct2017) — JS API                 │   │
│  │  License: Open                                           │   │
│  │                                                         │   │
│  │  Used with cooking method adjustments:                   │   │
│  │  raw value + tadka/fry/cream/restaurant multiplier       │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  Priority 4 (Fallback)                                          │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  LLM's Training Knowledge                                │   │
│  │                                                         │   │
│  │  When no database match found, the LLM estimates         │   │
│  │  from its own knowledge. Less accurate but always        │   │
│  │  available. Flagged as "estimated" in the output.        │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 6. Full System Integration — How Everything Connects

```
┌──────────────┐      ┌──────────────┐      ┌──────────────────────────────┐
│              │      │              │      │                              │
│  React       │ HTTP │  NestJS      │  WS  │  OpenClaw Gateway            │
│  Native      │─────>│  Backend     │─────>│                              │
│  App         │      │  (Proxy)     │      │  ┌────────────────────────┐  │
│              │<─────│              │<─────│  │  Agent: calorie-tracker │  │
│  - Camera    │      │  - Routes    │      │  │                        │  │
│  - Chat UI   │      │  - Image     │      │  │  Model: Sonnet 4.6     │  │
│  - Meal      │      │    upload    │      │  │  (Opus 4.6 fallback)   │  │
│    history   │      │  - WS proxy  │      │  │                        │  │
│  - Daily     │      │  - Auth      │      │  │  ┌──────────────────┐  │  │
│    summary   │      │    (later)   │      │  │  │  Tools:          │  │  │
│  - Settings  │      │              │      │  │  │  - log_meal      │  │  │
│              │      │              │      │  │  │  - nutrition      │  │  │
└──────────────┘      └──────────────┘      │  │  │    _lookup       │  │  │
                                            │  │  │  - daily_summary │  │  │
                                            │  │  │  - my_meals      │  │  │
                                            │  │  └────────┬─────────┘  │  │
                                            │  │           │            │  │
                                            │  └───────────┼────────────┘  │
                                            │              │               │
                                            │              ▼               │
                                            │  ┌────────────────────────┐  │
                                            │  │  SQLite Database        │  │
                                            │  │  meals.db               │  │
                                            │  └────────────────────────┘  │
                                            │              │               │
                                            │              ▼               │
                                            │  ┌────────────────────────┐  │
                                            │  │  Nutrition Data         │  │
                                            │  │  IFCT 2017 + INDB      │  │
                                            │  └────────────────────────┘  │
                                            │                              │
                                            └──────────────┬───────────────┘
                                                           │
                                                           ▼
                                            ┌──────────────────────────────┐
                                            │  LLM Provider API            │
                                            │  (Anthropic Claude)          │
                                            │                              │
                                            │  Sends: system prompt +      │
                                            │  conversation + food photo   │
                                            │                              │
                                            │  Receives: text response +   │
                                            │  tool calls                  │
                                            └──────────────────────────────┘
```

---

## 7. Key Architectural Decisions

| Decision | Rationale |
|----------|-----------|
| **Vision analysis in the LLM, not a separate CV model** | Frontier vision models (2026) outperform custom-trained food recognition. One model does both seeing and reasoning. |
| **HITL as natural conversation, not a separate UI flow** | The agent asks questions in chat and processes answers in the next turn. No special HITL machinery needed. |
| **Learning stored in SQLite, not vector DB** | Structured data (vessels, calories, cooking defaults) needs exact lookups, not fuzzy semantic search. SQLite is simpler and faster. |
| **Nutrition lookup as a tool, not embedded in system prompt** | Keeps the system prompt lean. The LLM calls nutrition_lookup only when it needs specific numbers, not for every turn. |
| **4 separate tools, not 1 mega-tool** | Each tool has a clear purpose. The LLM can call them independently or in sequence. Easier to test, debug, and evolve. |
| **Custom recipes > INDB > IFCT > LLM knowledge** | Priority cascade ensures the most personalized data wins. Over time, custom recipes dominate for regular meals. |
| **NestJS proxy even for MVP** | Gives a clean seam for auth, rate limiting, image upload handling, and multi-user when the time comes. Minimal overhead now. |
