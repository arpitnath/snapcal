# OpenClaw — High-Level System Design

This document describes the architecture of OpenClaw as a system. No code — pure architecture, components, data flows, and design decisions.

---

## 1. What OpenClaw Is

OpenClaw is a **multi-channel AI gateway**. It connects AI language models (Claude, GPT, Gemini, etc.) to messaging channels (Telegram, Discord, Slack, WhatsApp, etc.) through a unified agent system with tool calling, memory, and plugin extensibility.

Think of it as: **a local AI agent runtime that can talk to you on any messaging platform, use tools, remember context, and be extended with plugins.**

---

## 2. Overall System Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         CLIENTS / CHANNELS                          │
│                                                                     │
│  Telegram   WhatsApp   Discord   Slack   Web UI   CLI Terminal      │
│  Signal     iMessage   Matrix    Teams   IRC      React Native*     │
│                                                                     │
└──────────────────────────────┬──────────────────────────────────────┘
                               │
                    Inbound messages (text, photos,
                    audio, files) via platform APIs,
                    webhooks, polling, or WebSocket
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────────┐
│                       OPENCLAW GATEWAY                              │
│                                                                     │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────────────┐ │
│  │  HTTP/WS     │  │  Channel     │  │   Plugin Registry         │ │
│  │  Server      │  │  Manager     │  │                           │ │
│  │              │  │              │  │  - Channel plugins        │ │
│  │  - Auth      │  │  - Per-acct  │  │  - Provider plugins       │ │
│  │  - Protocol  │  │    lifecycle │  │  - Tool plugins           │ │
│  │  - Methods   │  │  - Restart   │  │  - Hook plugins           │ │
│  │  - Routing   │  │    backoff   │  │  - CLI extensions         │ │
│  │              │  │  - Health    │  │  - HTTP route extensions   │ │
│  └──────────────┘  └──────────────┘  └───────────────────────────┘ │
│                                                                     │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────────────┐ │
│  │  Agent       │  │  Routing     │  │   Sidecars                │ │
│  │  Runner      │  │  Engine      │  │                           │ │
│  │              │  │              │  │  - Cron service            │ │
│  │  - Session   │  │  - Bindings  │  │  - Health monitor          │ │
│  │  - System    │  │  - Session   │  │  - Config reloader         │ │
│  │    prompt    │  │    keys      │  │  - Heartbeat runner        │ │
│  │  - Tools     │  │  - Agent     │  │  - Discovery service       │ │
│  │  - LLM call  │  │    resolve   │  │  - Tailscale exposure      │ │
│  └──────────────┘  └──────────────┘  └───────────────────────────┘ │
│                                                                     │
└──────────────────────────────┬──────────────────────────────────────┘
                               │
                    Outbound LLM API calls
                               │
                               ▼
┌─────────────────────────────────────────────────────────────────────┐
│                        LLM PROVIDERS                                │
│                                                                     │
│  Anthropic (Claude)    OpenAI (GPT)     Google (Gemini)             │
│  Groq    Ollama    DeepSeek    Mistral    Together    xAI           │
│  HuggingFace    OpenRouter    Perplexity    Amazon Bedrock          │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 3. Gateway — The Core Runtime

The gateway is the heart of OpenClaw. It runs as a local server (or as a macOS menubar app) and manages everything.

### 3.1 Gateway Boot Sequence

```
openclaw gateway run
        │
        ▼
┌─────────────────┐
│ Load & Validate  │
│ Config           │──── ~/.openclaw/config.json
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Load Gateway     │
│ Plugins          │──── Discovery: workspace extensions/, ~/.openclaw/plugins/,
└────────┬────────┘      npm @openclaw/* packages, built-in bundled plugins
         │
         ▼
┌─────────────────┐
│ Initialize       │
│ Plugin Registry  │──── All plugins register: channels, providers, tools,
└────────┬────────┘      hooks, CLI extensions, HTTP routes, services
         │
         ▼
┌─────────────────┐
│ Start Channel    │
│ Manager          │──── Starts each configured channel account
└────────┬────────┘      in its own loop with restart backoff
         │
         ▼
┌─────────────────┐
│ Start HTTP/WS    │
│ Server           │──── Binds to configured port (default 18789)
└────────┬────────┘      Accepts WebSocket client connections
         │
         ▼
┌─────────────────┐
│ Start Sidecars   │──── Cron, health monitor, config reloader,
└────────┬────────┘      heartbeat, Tailscale, discovery
         │
         ▼
┌─────────────────┐
│ Run Boot Agent   │──── Executes BOOT.md agent turn (optional)
│ Turn             │      One-time post-startup initialization
└─────────────────┘
```

### 3.2 WebSocket Protocol

The gateway exposes a WebSocket server. Clients (Web UI, mobile apps, external tools) connect and exchange JSON messages.

```
┌──────────┐                          ┌──────────────┐
│  Client  │────── Connect ──────────>│   Gateway    │
│  (Web,   │                          │   WS Server  │
│   RN,    │<───── Auth Challenge ────│              │
│   CLI)   │────── Auth Token ───────>│              │
│          │<───── Auth OK ───────────│              │
│          │                          │              │
│          │────── RequestFrame ─────>│              │
│          │       { method:          │  ┌────────┐  │
│          │         "agent.run",     │  │Method  │  │
│          │         payload: {       │  │Dispatch│  │
│          │           message,       │  │        │  │
│          │           images,        │  │Routes  │  │
│          │           sessionKey     │  │to      │  │
│          │         }                │  │handler │  │
│          │       }                  │  └────────┘  │
│          │                          │              │
│          │<───── Streaming ─────────│              │
│          │       Response           │              │
│          │<───── Tool Events ───────│              │
│          │<───── Final Response ────│              │
└──────────┘                          └──────────────┘
```

**Key gateway methods:**

| Method | Purpose |
|--------|---------|
| `agent.run` | Send a message to an agent, get a response |
| `send.message` | Send a message to a channel |
| `channels.status` | Get channel health/connection status |
| `sessions.*` | List, manage, subscribe to sessions |
| `models.*` | List available models |

---

## 4. Plugin System

Everything in OpenClaw is a plugin — channels, LLM providers, tools, even some CLI commands. The plugin system is the extensibility backbone.

### 4.1 Plugin Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Plugin Discovery                      │
│                                                         │
│  Scans 4 locations for plugin packages:                 │
│                                                         │
│  1. extensions/          (workspace — bundled plugins)   │
│  2. ~/.openclaw/plugins/ (user-installed plugins)        │
│  3. npm @openclaw/*      (npm-installed plugins)         │
│  4. Built-in             (core bundled)                  │
│                                                         │
└────────────────────────┬────────────────────────────────┘
                         │
                         │  Each plugin has a package.json with
                         │  "openclaw": { "extensions": ["./index.ts"] }
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│                    Plugin Loader                         │
│                                                         │
│  Uses jiti (TypeScript runtime loader) to require()     │
│  plugin entry files at startup.                         │
│                                                         │
│  Two loading modes:                                     │
│    - "full": all capabilities active                    │
│    - "setup-only": only channel setup (for wizard)      │
│                                                         │
└────────────────────────┬────────────────────────────────┘
                         │
                         │  Each plugin's register(api) is called
                         │  with an OpenClawPluginApi instance
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│                   Plugin Registry                        │
│                                                         │
│  Central registry holding all registered capabilities:   │
│                                                         │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐    │
│  │  Channels   │  │  Providers  │  │  Tools      │    │
│  │  (20+)      │  │  (15+)      │  │  (varies)   │    │
│  └─────────────┘  └─────────────┘  └─────────────┘    │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐    │
│  │  Hooks      │  │  HTTP       │  │  CLI        │    │
│  │  (events)   │  │  Routes     │  │  Extensions │    │
│  └─────────────┘  └─────────────┘  └─────────────┘    │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐    │
│  │  Services   │  │  Commands   │  │  Setups     │    │
│  │  (bg tasks) │  │  (agent /)  │  │  (onboard)  │    │
│  └─────────────┘  └─────────────┘  └─────────────┘    │
│                                                         │
│  Active registry stored on globalThis via Symbol.for    │
│  (survives module reloads and jiti boundary crossings)  │
│                                                         │
└─────────────────────────────────────────────────────────┘
```

### 4.2 Plugin API Surface

When a plugin's `register(api)` function is called, it receives an API object with these registration methods:

```
OpenClawPluginApi
  │
  ├── registerChannel(plugin)       ── Register a messaging channel
  ├── registerProvider(provider)     ── Register an LLM provider
  ├── registerTool(tool)            ── Register an agent tool
  ├── registerHook(events, handler) ── Register event hooks
  ├── registerGatewayMethod(...)    ── Extend the WS protocol
  ├── registerHttpRoute(...)        ── Add HTTP endpoints
  ├── registerCli(registrar)        ── Extend the CLI
  ├── registerService(service)      ── Background services
  ├── registerCommand(command)      ── Agent slash commands
  ├── registerContextEngine(...)    ── Pluggable context engines
  │
  └── runtime                       ── Access to PluginRuntime
       ├── config                   ── Read agent configuration
       ├── agent                    ── Agent run control
       ├── subagent                 ── Spawn sub-agent turns
       ├── media                    ── Media processing
       ├── tts / stt               ── Text-to-speech / Speech-to-text
       ├── channel                  ── Channel dispatch + routing
       ├── tools                    ── Tool registry access
       ├── events                   ── Event bus
       ├── logging                  ── Structured logging
       └── state                    ── Plugin state management
```

### 4.3 Plugin Types (by purpose)

| Plugin Type | What It Does | Examples |
|-------------|-------------|----------|
| **Channel** | Connects a messaging platform | Telegram, Discord, Slack, WhatsApp, Matrix, Teams |
| **Provider** | Connects an LLM API | Anthropic, OpenAI, Google, Groq, Ollama, DeepSeek |
| **Tool** | Adds agent capabilities | Tavily (search), Firecrawl (scrape), Brave (search), Memory |
| **Speech** | TTS/STT providers | ElevenLabs, Deepgram |
| **Media** | Image/video processing | Fal (image gen), media-understanding |
| **Hybrid** | Multiple capabilities | Some plugins register channels + tools + hooks together |

---

## 5. Channel Architecture

Channels are the interface between users and agents. Each channel is a plugin that implements a standardized adapter contract.

### 5.1 Channel Plugin Contract

```
┌─────────────────────────────────────────────────────────────┐
│                     ChannelPlugin                            │
│                                                             │
│  Required:                                                  │
│  ├── id                    (unique channel identifier)      │
│  ├── meta                  (label, docs path, aliases)      │
│  ├── config                (account management)             │
│  │    ├── listAccountIds   (all configured accounts)        │
│  │    ├── resolveAccount   (get account details)            │
│  │    ├── isConfigured     (has valid config?)              │
│  │    └── isEnabled        (is account active?)             │
│  │                                                          │
│  Optional adapters (implement what you need):               │
│  ├── gateway               (start/stop account lifecycle)   │
│  ├── outbound              (send messages out)              │
│  │    ├── sendText                                          │
│  │    ├── sendMedia                                         │
│  │    ├── sendFormattedText                                 │
│  │    └── sendPoll                                          │
│  ├── status                (health probes, audit)           │
│  ├── setup                 (onboarding wizard config)       │
│  ├── security              (DM policy, allowlist)           │
│  ├── pairing               (channel pairing flow)           │
│  ├── groups                (group chat behavior)            │
│  ├── threading             (thread-based routing)           │
│  ├── streaming             (streaming output delivery)      │
│  ├── messaging             (inbound message normalization)  │
│  ├── heartbeat             (periodic health checks)         │
│  ├── actions               (message action handlers)        │
│  ├── directory             (contact/group discovery)        │
│  ├── auth                  (channel-specific auth)          │
│  └── allowlist             (sender allowlist management)    │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### 5.2 Channel Lifecycle

```
Gateway starts
      │
      ▼
Channel Manager
      │
      ├── For each configured channel account:
      │
      │   ┌──────────────────────────────────┐
      │   │  Start Account                    │
      │   │                                   │
      │   │  plugin.gateway.start(context)    │
      │   │                                   │
      │   │  Connects to platform API         │
      │   │  (webhook, polling, bot login)    │
      │   │                                   │
      │   │  Runs in its own async loop       │
      │   │  with exponential backoff:        │
      │   │    5s → 10s → 20s → ... → 5min   │
      │   │    max 10 restart attempts        │
      │   │                                   │
      │   │  Abort via signal on shutdown     │
      │   └──────────────────────────────────┘
      │
      └── Health monitor checks all accounts periodically
```

---

## 6. Message Flow — End to End

This is the complete journey of a message from a user through OpenClaw and back.

### 6.1 Inbound Flow

```
User sends message
(e.g., photo on Telegram)
        │
        ▼
┌─────────────────┐
│ Channel          │
│ Transport        │──── Platform-specific: Telegram polling,
│                  │     Discord bot events, WS frame, etc.
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Channel          │
│ Normalizes       │──── Downloads media (photos, audio, files)
│ Message          │     Extracts text, sender ID, group info
│                  │     Stores media to workspace
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Media            │
│ Understanding    │──── (Optional) Pre-analyzes media:
│ Pipeline         │     Vision model describes images
│                  │     Audio transcribed to text
│                  │     Documents extracted to text
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Routing          │
│ Engine           │──── Resolves: which agent handles this?
│                  │
│  Checks:         │     1. Peer-specific bindings
│  (in order)      │     2. Guild+role bindings (Discord)
│                  │     3. Guild/team bindings
│                  │     4. Account bindings
│                  │     5. Channel bindings
│                  │     6. Default → "main" agent
│                  │
│  Produces:       │     agentId + sessionKey
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Session Key      │
│ Resolution       │──── Compound key format:
│                  │     <agentId>:<channel>:<accountId>:<peerId>
│                  │
│                  │     This key determines conversation history,
│                  │     context continuity, and isolation.
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Agent            │
│ Command          │──── Entry point to the agent pipeline
│ (Pipeline Entry) │     (See Section 7 for agent details)
└────────┬────────┘
         │
         ▼
    Agent processes,
    calls tools,
    produces response
         │
         ▼
┌─────────────────┐
│ Deliver Agent    │
│ Result           │──── Routes response back to originating
│                  │     channel via outbound adapter
│                  │
│                  │     channel.outbound.sendText(...)
│                  │     channel.outbound.sendMedia(...)
└────────┬────────┘
         │
         ▼
User receives response
on their messaging platform
```

### 6.2 Image-Specific Flow

When a user sends a photo, there are two paths for the image to reach the LLM:

```
User sends photo
        │
        ▼
┌─────────────────────┐
│ Channel downloads    │
│ image to workspace   │──── Stored as file on disk
└────────┬────────────┘
         │
         ├─────────────────────────────────┐
         │                                 │
         ▼                                 ▼
┌─────────────────────┐     ┌─────────────────────┐
│ PATH A:             │     │ PATH B:             │
│ Media Understanding │     │ Native Vision       │
│ (Text Summary)      │     │ (Raw Image Bytes)   │
│                     │     │                     │
│ Vision model pre-   │     │ If agent's model     │
│ analyzes image →    │     │ supports vision:     │
│ text description    │     │ actual image bytes   │
│ injected into       │     │ sent as ImageContent │
│ prompt as text      │     │ blocks to the LLM   │
│                     │     │                     │
│ Works with ANY      │     │ Only for models with │
│ model (including    │     │ input: ["text",      │
│ text-only ones)     │     │        "image"]      │
└─────────────────────┘     └─────────────────────┘
         │                                 │
         └─────────────┬───────────────────┘
                       │
                       ▼
              LLM receives BOTH:
              - Text description from Path A
              - Actual image from Path B
              (when using a vision model)
```

---

## 7. Agent Pipeline

The agent is the "brain" — it receives a message, reasons about it, calls tools, and produces a response.

### 7.1 Agent Run Pipeline

```
Agent Command receives message + agentId + sessionKey
        │
        ▼
┌─────────────────┐
│ Load Agent       │
│ Config           │──── Reads from config: model, tools, skills,
│                  │     workspace, identity, behavioral overrides
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Resolve/Create   │
│ Session          │──── Loads existing session (conversation history)
│                  │     or creates a new one
│                  │     Session file: ~/.openclaw/agents/<id>/sessions/<sid>.jsonl
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Select Model     │
│                  │──── Resolves provider/model from:
│                  │     1. Agent config override
│                  │     2. Session override
│                  │     3. Global default
│                  │     4. Fallback chain
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Build System     │
│ Prompt           │──── Composed from (in order):
│                  │     1. Identity (name, emoji, persona)
│                  │     2. Authorized senders
│                  │     3. Tool descriptions
│                  │     4. Skills section
│                  │     5. Messaging/channel hints
│                  │     6. Memory guidance
│                  │     7. Runtime info (date, OS, host)
│                  │     8. Bootstrap context files
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Collect          │
│ Available Tools  │──── 1. Core tools (web_fetch, message, browser...)
│                  │     2. Plugin-registered tools
│                  │     3. Filtered by agent's allow/deny policy
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Run Embedded     │
│ Pi Agent         │──── The conversation loop:
│                  │
│  ┌─────────────────────────────────────────┐
│  │                                         │
│  │   User message + images                 │
│  │         │                               │
│  │         ▼                               │
│  │   ┌───────────┐                         │
│  │   │ LLM Turn  │ ◄── System prompt       │
│  │   │           │ ◄── Conversation history │
│  │   │           │ ◄── Available tools      │
│  │   │           │ ◄── Image content blocks │
│  │   └─────┬─────┘                         │
│  │         │                               │
│  │         ├── Text response → stream out  │
│  │         │                               │
│  │         ├── Tool call → execute tool     │
│  │         │       │                       │
│  │         │       ▼                       │
│  │         │   Tool result                 │
│  │         │       │                       │
│  │         │       ▼                       │
│  │         │   Back to LLM (loop)          │
│  │         │                               │
│  │         └── End turn → final response   │
│  │                                         │
│  └─────────────────────────────────────────┘
│                  │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Deliver Result   │──── Send response back via channel outbound
│                  │     Update session file with new turns
└─────────────────┘
```

### 7.2 Tool Dispatch Within the Agent Loop

```
LLM decides to call a tool
        │
        ▼
┌─────────────────┐
│ Parse Tool Call  │──── Extract: tool name, parameters (JSON)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Find Tool in     │──── Lookup in collected tools array
│ Registry         │     (core + plugin tools)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Validate         │──── TypeBox schema validation
│ Parameters       │     against tool's parameter schema
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Execute Tool     │──── Call tool.execute(toolCallId, params)
│                  │     Tool has full access to:
│                  │       - Local filesystem
│                  │       - Network
│                  │       - Config
│                  │       - Plugin runtime (subagents, etc.)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Return Result    │──── Tool returns AgentToolResult
│ to LLM          │     (text content blocks + metadata)
│                  │     LLM sees the result and continues
└─────────────────┘
```

---

## 8. Configuration & Storage

### 8.1 Config Structure

```
~/.openclaw/
├── config.json                    ── Main configuration file
│   ├── agents                     ── Agent definitions
│   │   ├── defaults               ── Global agent defaults
│   │   │   ├── model              ── Default LLM model
│   │   │   ├── workspace          ── Default workspace path
│   │   │   └── ...                ── Thinking, reasoning, sandbox, etc.
│   │   └── list[]                 ── Per-agent configurations
│   │       ├── id                 ── Agent identifier
│   │       ├── model              ── Agent-specific model (with fallbacks)
│   │       ├── workspace          ── Agent workspace directory
│   │       ├── identity           ── Name, emoji, avatar
│   │       ├── tools              ── Tool allow/deny policy
│   │       ├── skills             ── Skill allowlist
│   │       ├── bindings           ── Channel routing rules
│   │       └── ...
│   │
│   ├── channels                   ── Channel configurations
│   │   ├── telegram               ── Per-channel config
│   │   ├── discord                   (tokens, account IDs,
│   │   ├── whatsapp                   allowlists, etc.)
│   │   └── ...
│   │
│   ├── models                     ── Model/provider config
│   │   ├── default                ── Default model ID
│   │   └── providers[]            ── Provider configs
│   │       ├── id                 ── Provider name
│   │       ├── apiKey             ── API key (or env ref)
│   │       └── models[]           ── Available models
│   │
│   └── extensions                 ── Plugin-specific config
│       ├── memory-lancedb         ── Memory plugin settings
│       └── ...                    ── Any extension can have config here
│
├── credentials/                   ── Auth profiles for providers
├── agents/                        ── Per-agent runtime data
│   └── <agentId>/
│       ├── sessions/              ── Conversation history (JSONL)
│       ├── sessions.json          ── Session metadata index
│       └── workspace/             ── Agent workspace (files, context)
│           ├── IDENTITY.md        ── Agent persona
│           ├── SKILL.md           ── Agent skills
│           └── ...
│
├── plugins/                       ── User-installed plugins
├── memory/                        ── Vector memory (LanceDB)
│   └── lancedb/
└── sessions/                      ── Pi session files
```

### 8.2 Storage Summary

| What | Where | Format |
|------|-------|--------|
| Configuration | `~/.openclaw/config.json` | JSON |
| Conversation history | `~/.openclaw/agents/<id>/sessions/*.jsonl` | JSONL (one message per line) |
| Session metadata | `~/.openclaw/agents/<id>/sessions.json` | JSON |
| Auth credentials | `~/.openclaw/credentials/` | JSON |
| Vector memory | `~/.openclaw/memory/lancedb/` | LanceDB (columnar) |
| Agent workspace | `~/.openclaw/agents/<id>/workspace/` | Files (MD, JSON, etc.) |
| Plugin data | Plugin-specific (any local path) | Plugin decides |

---

## 9. Key Design Decisions

### 9.1 Why Plugin-First

Almost everything is a plugin — even core channels like Telegram and Discord live under `extensions/`. This means:
- Adding a new channel, provider, or tool follows the same pattern
- Plugins can be developed, tested, and distributed independently
- The core gateway is a thin orchestrator, not a monolith

### 9.2 Why Local-First

- Config, sessions, and data live on the local filesystem
- No cloud database or account system required
- The only network calls are to LLM provider APIs and messaging platform APIs
- Privacy: user data never leaves the machine (except what's sent to the LLM)

### 9.3 Why Lazy Loading

- CLI commands are lazy-registered (placeholder until first use)
- Channel send runtimes are lazy-loaded (only loaded when a message needs sending)
- Plugin tools are factory functions (instantiated at agent run time, not gateway boot)
- This keeps startup fast and memory footprint low

### 9.4 Why Global Singleton Registry

- The active plugin registry is stored on `globalThis` via `Symbol.for` keys
- This survives across ESM module reloads and jiti (TypeScript loader) boundary crossings
- Plugins loaded by jiti can access the same registry as the core gateway code

### 9.5 Why Compound Session Keys

- Format: `<agentId>:<channel>:<accountId>:<peerId>`
- This naturally isolates conversations: same user on Telegram vs Discord gets separate sessions
- Multi-agent routing: different agents can handle different channels/groups
- One gateway instance can serve multiple agents with independent histories

---

## 10. External Integration Points

For external applications (like a React Native app) connecting to OpenClaw:

```
┌────────────────┐     WebSocket      ┌──────────────────┐
│                │  ◄──────────────── │                  │
│   OpenClaw     │                    │  External Client │
│   Gateway      │  JSON RequestFrame │  (RN App, Bot,   │
│                │  ──────────────►   │   Dashboard)     │
│   Port 18789   │                    │                  │
│                │  Streaming events  │                  │
│                │  ◄──────────────── │                  │
│                │  ──────────────►   │                  │
└────────────────┘                    └──────────────────┘

Protocol:
  1. Client connects via WebSocket
  2. Client authenticates (token-based)
  3. Client sends RequestFrame JSON:
     { method: "agent.run", payload: { message, sessionKey, ... } }
  4. Gateway dispatches to appropriate handler
  5. Gateway streams back: tool events, partial responses, final result
  6. Client renders the response
```

The Web UI (`ui/` directory — Vite-based) already implements this exact pattern. Any external client that speaks the WebSocket protocol can integrate.
