import { classifyHttpError, classifyNetworkError } from '../errors.js';
import { parseSseStream } from '../streaming.js';
const DEFAULT_BASE_URL = 'https://api.openai.com/v1';
// ── Message conversion ───────────────────────────────────────────────────────
function extractText(parts) {
    return parts
        .filter((p) => p.type === 'text')
        .map((p) => p.text)
        .join('');
}
function toOpenAIMessages(messages, systemPrompt) {
    const result = [];
    if (systemPrompt) {
        result.push({ role: 'system', content: systemPrompt });
    }
    for (const msg of messages) {
        if (msg.role === 'user') {
            // Check for image content blocks (vision support)
            const hasImage = msg.content.some((p) => p.type === 'image');
            if (hasImage) {
                const contentParts = [];
                for (const part of msg.content) {
                    if (part.type === 'text') {
                        contentParts.push({ type: 'text', text: part.text });
                    }
                    else if (part.type === 'image' && part.source) {
                        const src = part.source;
                        contentParts.push({
                            type: 'image_url',
                            image_url: { url: `data:${src.media_type};base64,${src.data}` },
                        });
                    }
                }
                result.push({ role: 'user', content: contentParts });
            }
            else {
                result.push({ role: 'user', content: extractText(msg.content) });
            }
        }
        else if (msg.role === 'assistant') {
            const toolCallParts = msg.content.filter((p) => p.type === 'tool_call');
            const oaiMsg = {
                role: 'assistant',
                content: extractText(msg.content) || null,
            };
            if (toolCallParts.length > 0) {
                oaiMsg.tool_calls = toolCallParts.map((p) => ({
                    id: p.id,
                    type: 'function',
                    function: { name: p.name, arguments: JSON.stringify(p.arguments) },
                }));
            }
            result.push(oaiMsg);
        }
        else if (msg.role === 'tool') {
            const resultPart = msg.content.find((p) => p.type === 'tool_result');
            if (resultPart && resultPart.type === 'tool_result') {
                result.push({
                    role: 'tool',
                    content: resultPart.content,
                    tool_call_id: resultPart.toolCallId,
                });
            }
        }
    }
    return result;
}
function toOpenAITools(tools) {
    return tools.map((t) => ({
        type: 'function',
        function: {
            name: t.name,
            description: t.description,
            parameters: t.parameters,
        },
    }));
}
// ── Provider ─────────────────────────────────────────────────────────────────
export class OpenAIProvider {
    async *stream(messages, tools, config, signal) {
        const baseUrl = (config.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
        const url = `${baseUrl}/chat/completions`;
        const apiKey = config.apiKey ?? process.env['OPENAI_API_KEY'] ?? '';
        const isReasoningModel = config.model.startsWith('o') || config.model.includes('gpt-5');
        const body = {
            model: config.model,
            messages: toOpenAIMessages(messages, config.systemPrompt),
            stream: true,
            stream_options: { include_usage: true },
            ...(tools.length > 0 ? { tools: toOpenAITools(tools), tool_choice: 'auto' } : {}),
            ...(!isReasoningModel && config.temperature !== undefined ? { temperature: config.temperature } : {}),
            ...(config.maxTokens !== undefined ? { max_completion_tokens: config.maxTokens } : {}),
        };
        let response;
        try {
            response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${apiKey}`,
                },
                body: JSON.stringify(body),
                signal,
            });
        }
        catch (err) {
            throw classifyNetworkError('openai', err instanceof Error ? err : new Error(String(err)));
        }
        if (!response.ok) {
            const text = await response.text().catch(() => 'unknown error');
            throw classifyHttpError('openai', response.status, text);
        }
        if (!response.body) {
            throw classifyNetworkError('openai', new Error('empty response body'));
        }
        const reader = response.body.getReader();
        // Accumulate tool calls by index (arguments arrive as partial JSON strings)
        const pendingToolCalls = new Map();
        let accumulatedContent = '';
        let finishReason = null;
        let usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
        for await (const data of parseSseStream(reader)) {
            let chunk;
            try {
                chunk = JSON.parse(data);
            }
            catch {
                continue;
            }
            if (chunk.usage) {
                usage = {
                    inputTokens: chunk.usage.prompt_tokens,
                    outputTokens: chunk.usage.completion_tokens,
                    cacheReadTokens: 0,
                    cacheWriteTokens: 0,
                };
            }
            for (const choice of chunk.choices) {
                if (choice.finish_reason) {
                    finishReason = choice.finish_reason;
                }
                const { delta } = choice;
                if (delta.content) {
                    accumulatedContent += delta.content;
                    yield { type: 'text_delta', text: delta.content };
                }
                if (delta.tool_calls) {
                    for (const tc of delta.tool_calls) {
                        const existing = pendingToolCalls.get(tc.index);
                        if (!existing) {
                            pendingToolCalls.set(tc.index, {
                                id: tc.id ?? `openai_call_${tc.index}`,
                                name: tc.function?.name ?? '',
                                argumentsBuffer: tc.function?.arguments ?? '',
                            });
                        }
                        else {
                            if (tc.id)
                                existing.id = tc.id;
                            if (tc.function?.name)
                                existing.name += tc.function.name;
                            if (tc.function?.arguments)
                                existing.argumentsBuffer += tc.function.arguments;
                        }
                    }
                }
            }
        }
        const toolCalls = [];
        for (const [, pending] of [...pendingToolCalls.entries()].sort(([a], [b]) => a - b)) {
            let args = {};
            try {
                args = JSON.parse(pending.argumentsBuffer);
            }
            catch {
                args = { _raw: pending.argumentsBuffer };
            }
            toolCalls.push({ id: pending.id, name: pending.name, arguments: args });
            yield { type: 'tool_call', id: pending.id, name: pending.name, arguments: args };
        }
        yield { type: 'usage', usage };
        const stopReason = finishReason === 'tool_calls' ? 'tool_use' : finishReason === 'length' ? 'max_tokens' : 'end_turn';
        const llmResponse = {
            content: accumulatedContent,
            toolCalls,
            stopReason,
            usage,
        };
        yield { type: 'done', response: llmResponse };
    }
}
