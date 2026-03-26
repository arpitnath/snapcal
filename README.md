# SnapCal

AI-powered Indian food calorie tracker. Snap a photo of your meal, get accurate calories and macros.

## Project Structure

```
snapcal/
├── runtime/          # OpenClaw agent runtime (forked)
├── server/           # NestJS backend API
├── client/
│   ├── web/          # React web app (MVP)
│   └── mobile/       # React Native app (post-MVP)
└── prd_discussion/   # Product requirement documents
```

## Stack

- **Agent Runtime:** OpenClaw (gateway, plugin SDK, agent pipeline)
- **Backend:** NestJS + TypeScript
- **Web Client:** React + Vite + Tailwind CSS
- **Mobile Client:** React Native + TypeScript (post-MVP)
- **LLM:** Claude Sonnet 4.6 (primary), Opus 4.6 (fallback)
- **Database:** SQLite (MVP), PostgreSQL (production)
- **Nutrition Data:** IFCT 2017 + INDB + custom recipes
