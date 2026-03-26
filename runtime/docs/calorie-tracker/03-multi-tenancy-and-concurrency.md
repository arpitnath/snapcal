# Multi-Tenancy & Concurrency — OpenClaw as a Shared Agent Runtime

This document captures the brainstorming around running OpenClaw as a multi-tenant agent backend with concurrent workloads, and the architecture pattern that emerged.

---

## 1. The Problem

You have multiple tenants (users, enterprises, organizations) each sending agent requests. Some are heavy (60-second workflows burning 50K tokens), some are light (simple questions, 3 seconds). Requirements:

- Tenant B shouldn't wait for Tenant A's heavy task
- No single tenant should hog all resources
- Per-tenant rate limiting and token budgets
- 14 tenants, 3-5 concurrent agent runs at any time (initial scale)
- No Lambda cold starts, no Docker overhead

---

## 2. What OpenClaw Provides Natively

### Concurrency: Lane-Based Parallelism

OpenClaw's queue system is lane-aware:

```
Session Lane A (agent:tenantA:main)  ──→  [Run 1] ──→ [Run 2] ──→ ...  (serialized)
Session Lane B (agent:tenantB:main)  ──→  [Run 1] ──→ ...              (serialized)
Session Lane C (cron:daily-report)   ──→  [Run 1] ──→ ...              (serialized)
                                              │
                                              ▼
                                     Global concurrency cap
                                     (agents.defaults.maxConcurrent)
```

- Each session key is its own lane — serialized within, concurrent across
- Global cap via `maxConcurrent` (default 4 for main, 8 for subagent)
- Sub-agent lanes don't block inbound reply lanes
- Different tenants on different session keys = concurrent by default

### Multi-Agent: Per-Tenant Isolation

Each agent can have its own:
- Workspace (files, memory, identity)
- Auth profiles (API keys, OAuth tokens)
- Model selection (with fallbacks)
- Tool policies (allow/deny)
- Session history

### What It Does NOT Provide

| Concern | Status |
|---------|--------|
| Per-tenant rate limiting | Not built-in |
| Per-tenant token budgets | Not built-in |
| Queue priority per tenant | Not built-in |
| Tenant-level cost attribution | Not built-in |
| Hostile tenant isolation | Explicitly not designed for this |
| Per-user billing/metering | Not built-in |

The docs are explicit: *"OpenClaw operates under a personal assistant trust model: one trusted operator boundary per gateway."*

---

## 3. The Architecture: BullMQ Workers + OpenClaw Gateway

### Pattern

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────────┐
│              │     │              │     │              │     │                  │
│  Client      │────>│  NestJS API  │────>│  BullMQ      │────>│  Worker Pool     │
│  (RN App,    │     │              │     │  (Redis)     │     │                  │
│   Web, etc.) │     │  - Auth      │     │              │     │  Worker 1 ──────>│──┐
│              │     │  - Tenant    │     │  - Priority  │     │  Worker 2 ──────>│──┤
│              │     │    routing   │     │    queues    │     │  Worker 3 ──────>│──┤
│              │     │  - Rate      │     │  - Per-tenant│     │  Worker 4 ──────>│──┤
│              │     │    limiting  │     │    rate      │     │  Worker 5 (idle) │  │
│              │     │  - Token     │     │    limits    │     │                  │  │
│              │     │    budgets   │     │  - Retries   │     └──────────────────┘  │
│              │     │              │     │  - DLQ       │                           │
└──────────────┘     └──────────────┘     └──────────────┘                           │
                                                                                     │
                     ┌───────────────────────────────────────────────────────────────┘
                     │
                     ▼
          ┌──────────────────────┐
          │  OpenClaw Gateway    │
          │                      │
          │  Single process      │
          │  Port 18789          │
          │                      │
          │  HTTP APIs:          │
          │  POST /v1/chat/      │
          │    completions       │
          │  POST /tools/invoke  │
          │                      │
          │  maxConcurrent: 8    │
          │                      │
          │  Handles:            │
          │  - Agent loop        │
          │  - Tool dispatch     │
          │  - Session/history   │
          │  - Compaction        │
          │  - Memory            │
          │  - Media understand. │
          │  - Model failover    │
          └──────────────────────┘
```

### Why This Works

Each BullMQ worker is a separate Node process that makes **HTTP calls** to the OpenClaw gateway. Key insight: OpenClaw's `/v1/chat/completions` (OpenAI-compatible) and `/tools/invoke` endpoints are stateless REST — no WebSocket state management per worker needed.

```
Worker process:
  1. Pick job from BullMQ queue
  2. Read tenant config (model, session key, tools)
  3. POST /v1/chat/completions to OpenClaw gateway
  4. Receive response (streaming or blocking)
  5. Log usage, update tenant token budget
  6. Return result to NestJS → client
```

Enterprise A's heavy 60-second run occupies Worker 1. Enterprise B's simple question goes to Worker 2 immediately. No waiting.

---

## 4. What Each Layer Owns

### NestJS API (Tenant Layer)

| Responsibility | How |
|----------------|-----|
| Authentication | JWT/API keys per tenant |
| Tenant routing | Map tenant → session key, agent config |
| Rate limiting | Per-tenant request caps (before queue) |
| Token budgets | Track usage from gateway responses, enforce caps |
| Billing/metering | Log per-request token usage, attribute to tenant |
| Request validation | Schema validation before queueing |

### BullMQ Queue (Orchestration Layer)

| Responsibility | How |
|----------------|-----|
| Job prioritization | `priority` field per job, tenant-based |
| Per-tenant rate limits | BullMQ rate limiter per tenant group |
| Concurrency control | Worker count = max concurrent agent runs |
| Retries | Configurable per job type |
| Dead letter queue | Failed jobs captured for debugging |
| Job timeout | Per-job timeout matching agent timeout |

### Worker Pool (Execution Layer)

| Responsibility | How |
|----------------|-----|
| Job execution | HTTP POST to OpenClaw gateway |
| Streaming | SSE consumption from `/v1/chat/completions?stream=true` |
| Result delivery | Push to NestJS via callback/Redis pub-sub |
| Health monitoring | Check gateway health before processing |

### OpenClaw Gateway (Agent Runtime)

| Responsibility | How |
|----------------|-----|
| Agent loop | Pi embedded runner with tool dispatch |
| Session management | JSONL history, compaction, auto-reset |
| System prompt | Workspace templates (AGENTS.md, SOUL.md, etc.) |
| Tool dispatch | Plugin SDK tools with TypeBox schemas |
| Memory | File-based + vector search |
| Media understanding | Image/audio/video pre-digest |
| Model failover | Auth rotation + fallback chains |
| Context management | Compaction, pruning, pluggable context engines |

---

## 5. Why OpenClaw vs Direct LLM Calls

The worker could skip OpenClaw and call Anthropic/OpenAI directly. Here's what you'd lose:

| Capability | With OpenClaw | Without (build yourself) |
|------------|--------------|--------------------------|
| Agent loop (multi-turn tool use) | Built-in | Build it |
| Tool dispatch + schemas | Plugin SDK + TypeBox | Build it |
| Session/history persistence | JSONL with compaction | Build it (SQLite/Postgres) |
| System prompt composition | Workspace templates | String templates |
| Memory (short + long term) | Built-in + vector search | Build it |
| Media understanding | Auto-detect across providers | Build it |
| Model failover + auth rotation | Built-in exponential backoff | Build it |
| Context window management | Auto-compaction + pruning | Build it |
| Sub-agent orchestration | sessions_spawn + announce | Build it |
| Skills system | SKILL.md hot-reload | Build it |

For 14 tenants doing AI agent work with tools, memory, and media — that's months of plumbing you skip.

---

## 6. Scaling Considerations

### Current Scale: 14 Tenants, 3-5 Concurrent Runs

```
1 OpenClaw Gateway (maxConcurrent: 8)
5 BullMQ Workers
1 Redis instance
= Handles it easily on a single machine
```

### Medium Scale: 50-100 Tenants, 10-20 Concurrent Runs

```
2-3 OpenClaw Gateways (via --profile, different ports)
  Gateway A (port 18789) → tenants 1-35
  Gateway B (port 19001) → tenants 36-70
  Gateway C (port 19201) → tenants 71-100
10-15 BullMQ Workers
  Workers route to correct gateway based on tenant → gateway mapping
1 Redis cluster
```

OpenClaw's `--profile` system auto-scopes state dir + config per instance. Each gateway is fully isolated.

### Large Scale: 500+ Tenants

At this point you'd likely:
- Run gateways in containers (one per pod/instance)
- Use Kubernetes for gateway lifecycle
- Workers discover gateways via service registry
- Or evaluate whether the OpenClaw layer still provides enough value vs a custom agent runtime

---

## 7. Tenant Configuration Model

Each tenant needs its own agent configuration. Two approaches:

### Approach A: Per-Tenant Agent (Multi-Agent on Shared Gateway)

```
agents:
  list:
    - id: "tenant-acme"
      model: { primary: "anthropic/claude-sonnet-4-6" }
      workspace: "~/.openclaw/workspaces/tenant-acme"
      tools: { allow: ["log_meal", "nutrition_lookup", "daily_summary"] }

    - id: "tenant-globex"
      model: { primary: "openai/gpt-4o" }
      workspace: "~/.openclaw/workspaces/tenant-globex"
      tools: { allow: ["log_meal", "nutrition_lookup"] }
```

Worker sets `x-openclaw-agent-id: tenant-acme` header or uses `model: "openclaw:tenant-acme"` in the chat completions request.

- Pros: Full isolation (workspace, sessions, tools, model)
- Cons: Config file grows with tenants, hot-reload handles it but has limits

### Approach B: Shared Agent, Per-Tenant Session Keys

One agent, but workers route via unique session keys:

```
Session key: agent:main:tenant-acme:user-123
Session key: agent:main:tenant-globex:user-456
```

Worker sets `x-openclaw-session-key` header per request.

- Pros: Simple config, one agent definition
- Cons: Shared workspace/tools/model, less isolation

### Recommendation for MVP

**Approach A for the product agent** (one agent per tenant with their own workspace — gives tool/model customization per tenant). Managed by NestJS, which generates the OpenClaw config programmatically and triggers hot-reload.

---

## 8. Request Flow — Complete Sequence

```
1. Client sends request
   { tenantId: "acme", message: "Log this meal", image: <base64> }
        │
        ▼
2. NestJS API
   - Authenticate tenant (JWT)
   - Check rate limit (per-tenant, reject if exceeded)
   - Check token budget (per-tenant, reject if exceeded)
   - Resolve: agentId, sessionKey, model preference
        │
        ▼
3. BullMQ Queue
   - Add job with:
     { tenantId, agentId, sessionKey, message, image, priority }
   - Priority: premium tenants get lower numbers (higher priority)
   - Per-tenant rate limiter: max N concurrent jobs per tenant
        │
        ▼
4. Worker picks job
   - POST to OpenClaw gateway:
     POST /v1/chat/completions
     {
       model: "openclaw:tenant-acme",
       messages: [{ role: "user", content: [...text, ...image] }],
       stream: true
     }
     Headers:
       Authorization: Bearer <gateway-token>
       x-openclaw-session-key: agent:tenant-acme:user-123
        │
        ▼
5. OpenClaw Gateway
   - Routes to agent "tenant-acme"
   - Loads session history for session key
   - Builds system prompt (workspace templates + tools + skills)
   - Injects image as vision content block
   - Runs agent loop:
     - LLM analyzes photo
     - Calls nutrition_lookup tool
     - Calls log_meal tool
     - Produces response
   - Returns streaming SSE response
        │
        ▼
6. Worker receives response
   - Parses streaming chunks
   - Logs token usage (from response headers/body)
   - Pushes result back to NestJS (Redis pub-sub or callback)
        │
        ▼
7. NestJS API
   - Update tenant token usage counter
   - Deliver response to client (WebSocket push or SSE)
   - Store any metadata (meal logged, daily total updated)
```

---

## 9. Key Decisions Captured

| Decision | Rationale |
|----------|-----------|
| BullMQ over custom queue | Priority queues, per-tenant rate limits, retries, DLQ — all built-in. Battle-tested. |
| Workers as HTTP clients | OpenClaw's REST APIs are stateless. No WS state management per worker. Simpler. |
| Single gateway for MVP | 14 tenants, 3-5 concurrent runs. One process handles it. Scale later with profiles. |
| NestJS owns tenant logic | Auth, rate limiting, token budgets, billing — all in the proxy. OpenClaw stays domain-agnostic. |
| OpenClaw owns agent runtime | Session management, tools, memory, media, failover — too much to rebuild. Use what exists. |
| Per-tenant agents (Approach A) | Full isolation per tenant. NestJS generates config programmatically. |

---

## 10. What NOT to Build Yet

- Kubernetes orchestration (single machine is fine for 14 tenants)
- Multi-gateway load balancing (one gateway handles the load)
- Custom agent runtime (OpenClaw provides this)
- Per-tenant billing dashboard (track usage in NestJS, build UI later)
- Auto-scaling workers (fixed pool of 5 is sufficient)
