import fs from "node:fs";
import path from "node:path";
import { Cortex, AgentLoop, ToolRegistry, ResilientCortex } from "./cortex/index.js";
import type { AgentEvent, Message, ToolDefinition, CortexConfig } from "./cortex/types.js";
import { snapcalTools, setDbAdapter } from "./tools/index.js";
import type { DbAdapter } from "./tools/index.js";
import { SNAPCAL_SYSTEM_PROMPT } from "./prompt.js";

function buildCortexConfig(): CortexConfig {
  const provider = (process.env.SNAPCAL_PROVIDER || "anthropic") as CortexConfig["provider"];
  const model = process.env.SNAPCAL_MODEL || (provider === "openai" ? "gpt-5.4-mini" : "claude-sonnet-4-6");
  const apiKey = provider === "openai"
    ? process.env.OPENAI_API_KEY
    : process.env.ANTHROPIC_API_KEY;

  return {
    provider,
    model,
    apiKey,
    maxTokens: 4096,
    temperature: 0.3,
    promptCaching: provider === "anthropic",
    retry: {
      maxRetries: 3,
      baseDelayMs: 1000,
      maxDelayMs: 8000,
      retryableCategories: ["rate_limit", "timeout", "server", "network"],
    },
  };
}

function buildToolRegistry(): ToolRegistry {
  const registry = new ToolRegistry();

  for (const tool of snapcalTools) {
    const definition: ToolDefinition = {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters as ToolDefinition["parameters"],
    };

    registry.register(definition, async (_name: string, args: Record<string, unknown>, signal?: AbortSignal) => {
      const timeout = AbortSignal.timeout(30_000);
      const effectiveSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
      const result = await tool.execute(crypto.randomUUID(), args, effectiveSignal);
      return typeof result === "string" ? result : JSON.stringify(result);
    });
  }

  return registry;
}

let _cortex: ResilientCortex | null = null;
let _registry: ToolRegistry | null = null;

function ensureInitialized() {
  if (!_cortex) {
    _cortex = new ResilientCortex(buildCortexConfig());
  }
  if (!_registry) {
    _registry = buildToolRegistry();
  }
  return { cortex: _cortex, registry: _registry };
}

export interface AnalysisOptions {
  history?: Message[];
  onEvent?: (event: AgentEvent) => void;
  signal?: AbortSignal;
  dbAdapter?: DbAdapter;
}

export async function runAnalysis(
  photoBase64: string,
  options: AnalysisOptions = {},
): Promise<{ response: string; events: AgentEvent[] }> {
  if (options.dbAdapter) {
    setDbAdapter(options.dbAdapter);
  }

  const { cortex, registry } = ensureInitialized();

  // Save photo to temp file
  const tmpDir = path.join(process.env.HOME || "/tmp", ".snapcal", "tmp");
  if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
  const photoPath = path.join(tmpDir, `meal-${Date.now()}.jpg`);
  fs.writeFileSync(photoPath, Buffer.from(photoBase64, "base64"));

  const userMessage = `Analyze this meal photo and calculate calories for each item. Use the nutrition_lookup tool for accurate data, then log the meal with log_meal. Photo path: ${photoPath}`;

  const messages: Message[] = [
    ...(options.history || []),
    {
      role: "user",
      content: [
        { type: "text", text: userMessage },
        {
          type: "image" as any,
          source: { type: "base64", media_type: "image/jpeg", data: photoBase64 },
        } as any,
      ],
    },
  ];

  const events: AgentEvent[] = [];
  const loop = new AgentLoop({
    cortex,
    tools: registry.getDefinitions(),
    executeToolCall: registry.toExecutorFn(),
    systemPrompt: SNAPCAL_SYSTEM_PROMPT,
    maxRounds: 20,
    onEvent: (event) => {
      events.push(event);
      options.onEvent?.(event);
    },
  });

  const result = await loop.run(messages, options.signal);
  return { response: result.response, events };
}

export async function sendMessage(
  message: string,
  options: AnalysisOptions = {},
): Promise<{ response: string; events: AgentEvent[] }> {
  if (options.dbAdapter) {
    setDbAdapter(options.dbAdapter);
  }

  const { cortex, registry } = ensureInitialized();

  const messages: Message[] = [
    ...(options.history || []),
    { role: "user", content: [{ type: "text", text: message }] },
  ];

  const events: AgentEvent[] = [];
  const loop = new AgentLoop({
    cortex,
    tools: registry.getDefinitions(),
    executeToolCall: registry.toExecutorFn(),
    systemPrompt: SNAPCAL_SYSTEM_PROMPT,
    maxRounds: 20,
    onEvent: (event) => {
      events.push(event);
      options.onEvent?.(event);
    },
  });

  const result = await loop.run(messages, options.signal);
  return { response: result.response, events };
}
