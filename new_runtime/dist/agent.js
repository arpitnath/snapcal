import fs from "node:fs";
import path from "node:path";
import { AgentLoop, ToolRegistry, ResilientCortex } from "./cortex/index.js";
import { snapcalTools } from "./tools/index.js";
import { getDb } from "./db/connection.js";
import { initSchema } from "./db/schema.js";
import { SNAPCAL_SYSTEM_PROMPT } from "./prompt.js";
// Initialize database on first import
const db = getDb();
initSchema(db);
function buildCortexConfig() {
    const provider = (process.env.SNAPCAL_PROVIDER || "anthropic");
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
function buildToolRegistry() {
    const registry = new ToolRegistry();
    for (const tool of snapcalTools) {
        const definition = {
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters,
        };
        registry.register(definition, async (_name, args, signal) => {
            const timeout = AbortSignal.timeout(30_000);
            const effectiveSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
            const result = await tool.execute(crypto.randomUUID(), args, effectiveSignal);
            return typeof result === "string" ? result : JSON.stringify(result);
        });
    }
    return registry;
}
let _cortex = null;
let _registry = null;
function ensureInitialized() {
    if (!_cortex) {
        _cortex = new ResilientCortex(buildCortexConfig());
    }
    if (!_registry) {
        _registry = buildToolRegistry();
    }
    return { cortex: _cortex, registry: _registry };
}
export async function runAnalysis(photoBase64, options = {}) {
    const { cortex, registry } = ensureInitialized();
    // Save photo to temp file
    const tmpDir = path.join(process.env.HOME || "/tmp", ".snapcal", "tmp");
    if (!fs.existsSync(tmpDir))
        fs.mkdirSync(tmpDir, { recursive: true });
    const photoPath = path.join(tmpDir, `meal-${Date.now()}.jpg`);
    fs.writeFileSync(photoPath, Buffer.from(photoBase64, "base64"));
    const userMessage = `Analyze this meal photo and calculate calories for each item. Use the nutrition_lookup tool for accurate data, then log the meal with log_meal. Photo path: ${photoPath}`;
    const messages = [
        ...(options.history || []),
        {
            role: "user",
            content: [
                { type: "text", text: userMessage },
                {
                    type: "image",
                    source: { type: "base64", media_type: "image/jpeg", data: photoBase64 },
                },
            ],
        },
    ];
    const events = [];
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
export async function sendMessage(message, options = {}) {
    const { cortex, registry } = ensureInitialized();
    const messages = [
        ...(options.history || []),
        { role: "user", content: [{ type: "text", text: message }] },
    ];
    const events = [];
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
