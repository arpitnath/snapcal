import type {
  AgentEvent,
  AgentLoopConfig,
  AgentRunResult,
  LLMResponse,
  Message,
  MessagePart,
  StopReason,
  TokenUsage,
  ToolCall,
} from './types.js';
import { AgentCircuitBreakerError } from './types.js';
import { mergeTokenUsage } from './streaming.js';

const DEFAULT_MAX_ROUNDS = 200;
const DEFAULT_MAX_SAME_TOOL_CALLS = 50;
const DEFAULT_MAX_CONSECUTIVE_FAILURES = 10;
const MAX_TOOL_RESULT_CHARS = 30_000;
const SNAPSHOT_PLACEHOLDER = '[Previous snapshot omitted — use the latest snapshot for current page state]';

function isSnapshotResult(content: string): boolean {
  return content.includes('<browser-content source="snapshot"');
}

function pruneOldSnapshots(messages: Message[], keepLast: number): void {
  const snapshotIndices: number[] = [];

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    if (msg.role !== 'tool') continue;
    for (const part of msg.content) {
      if (part.type === 'tool_result' && typeof part.content === 'string' && isSnapshotResult(part.content)) {
        snapshotIndices.push(i);
      }
    }
  }

  const toPrune = snapshotIndices.slice(0, Math.max(0, snapshotIndices.length - keepLast));

  for (const idx of toPrune) {
    const msg = messages[idx];
    msg.content = msg.content.map((part) => {
      if (part.type === 'tool_result' && typeof part.content === 'string' && isSnapshotResult(part.content)) {
        return { ...part, content: SNAPSHOT_PLACEHOLDER };
      }
      return part;
    });
  }
}

export class AgentLoop {
  private readonly maxRounds: number;
  private readonly maxSameToolCalls: number;
  private readonly maxConsecutiveFailures: number;

  constructor(private readonly config: AgentLoopConfig) {
    this.maxRounds = config.maxRounds ?? DEFAULT_MAX_ROUNDS;
    this.maxSameToolCalls = config.maxSameToolCalls ?? DEFAULT_MAX_SAME_TOOL_CALLS;
    this.maxConsecutiveFailures = config.maxConsecutiveFailures ?? DEFAULT_MAX_CONSECUTIVE_FAILURES;
  }

  async run(initialMessages: Message[], signal?: AbortSignal): Promise<AgentRunResult> {
    const messages: Message[] = [...initialMessages];
    const { tools, executeToolCall, systemPrompt, onEvent } = this.config;

    const toolCallCounts: Record<string, number> = {};
    let consecutiveFailures = 0;
    let round = 0;
    let totalUsage: TokenUsage = {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    };
    let hadToolCalls = false;

    while (round < this.maxRounds) {
      round++;

      pruneOldSnapshots(messages, 2);

      let accumulatedContent = '';
      const accumulatedToolCalls: ToolCall[] = [];
      let usage: TokenUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
      let stopReason: StopReason = 'end_turn';

      for await (const event of this.config.cortex.stream(messages, { tools, systemPrompt, signal })) {
        switch (event.type) {
          case 'text_delta':
            accumulatedContent += event.text;
            onEvent?.({ type: 'text_delta', text: event.text });
            break;
          case 'tool_call':
            accumulatedToolCalls.push({ id: event.id, name: event.name, arguments: event.arguments });
            break;
          case 'usage':
            usage = event.usage;
            break;
          case 'status':
            onEvent?.({ type: 'status', message: event.message });
            break;
          case 'done':
            stopReason = event.response.stopReason;
            break;
        }
      }

      const response: LLMResponse = { content: accumulatedContent, toolCalls: accumulatedToolCalls, stopReason, usage };

      totalUsage = mergeTokenUsage(totalUsage, response.usage);

      if (response.stopReason !== 'tool_use' || response.toolCalls.length === 0) {
        if (!hadToolCalls) {
          onEvent?.({ type: 'done', response: response.content, rounds: round, usage: totalUsage });
          return { response: response.content, rounds: round, usage: totalUsage };
        }
        // Model stopped calling tools mid-conversation — proceed to synthesis
        break;
      }

      hadToolCalls = true;

      for (const tc of response.toolCalls) {
        toolCallCounts[tc.name] = (toolCallCounts[tc.name] ?? 0) + 1;
        if (toolCallCounts[tc.name] > this.maxSameToolCalls) {
          throw new AgentCircuitBreakerError(
            `Tool '${tc.name}' called ${toolCallCounts[tc.name]} times (max ${this.maxSameToolCalls})`,
          );
        }
        onEvent?.({ type: 'tool_call', round, name: tc.name, args: tc.arguments });
      }

      const assistantParts: MessagePart[] = [];
      if (response.content) {
        assistantParts.push({ type: 'text', text: response.content });
      }
      for (const tc of response.toolCalls) {
        assistantParts.push({ type: 'tool_call', id: tc.id, name: tc.name, arguments: tc.arguments });
      }
      messages.push({ role: 'assistant', content: assistantParts });

      // Execute tool calls in parallel, collect results before updating failure counter
      const toolResults = await Promise.all(
        response.toolCalls.map(async (tc) => {
          try {
            const result = await executeToolCall(tc.name, tc.arguments, signal);
            onEvent?.({ type: 'tool_result', name: tc.name, result, success: true });
            return { toolCallId: tc.id, toolName: tc.name, content: result, isError: false };
          } catch (err) {
            const errMsg = err instanceof Error ? err.message : String(err);
            onEvent?.({ type: 'tool_result', name: tc.name, result: errMsg, success: false });
            return { toolCallId: tc.id, toolName: tc.name, content: errMsg, isError: true };
          }
        }),
      );

      // Update failure counter after all parallel executions complete
      const hasAnySuccess = toolResults.some((r) => !r.isError);
      const failureCount = toolResults.filter((r) => r.isError).length;

      if (hasAnySuccess) {
        consecutiveFailures = 0;
      } else {
        consecutiveFailures += failureCount;
      }

      if (consecutiveFailures >= this.maxConsecutiveFailures) {
        throw new AgentCircuitBreakerError(
          `${consecutiveFailures} consecutive tool failures`,
        );
      }

      for (const result of toolResults) {
        let content = result.content;
        if (content.length > MAX_TOOL_RESULT_CHARS) {
          content = content.slice(0, MAX_TOOL_RESULT_CHARS) + '\n... (truncated)';
        }
        messages.push({
          role: 'tool',
          content: [{
            type: 'tool_result',
            toolCallId: result.toolCallId,
            toolName: result.toolName,
            content,
            isError: result.isError,
          }],
        });
      }

      onEvent?.({ type: 'round_complete', round });
    }

    if (round >= this.maxRounds) {
      throw new AgentCircuitBreakerError(`Max rounds reached (${this.maxRounds})`);
    }

    // Explicit synthesis step: final call with no tools
    onEvent?.({ type: 'synthesis_start' });

    const synthesisSystemPrompt = systemPrompt
      ? `${systemPrompt}\n\nYou are in synthesis mode. Provide a comprehensive final response based on all tool results. Do not call any more tools.`
      : 'Provide a comprehensive final response based on all tool results.';

    pruneOldSnapshots(messages, 1);

    let synthesisContent = '';
    let synthesisUsage: TokenUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };

    for await (const event of this.config.cortex.stream(messages, { tools: [], systemPrompt: synthesisSystemPrompt, signal })) {
      switch (event.type) {
        case 'text_delta':
          synthesisContent += event.text;
          onEvent?.({ type: 'text_delta', text: event.text });
          break;
        case 'usage':
          synthesisUsage = event.usage;
          break;
        case 'status':
          onEvent?.({ type: 'status', message: event.message });
          break;
        case 'done':
          break;
      }
    }

    totalUsage = mergeTokenUsage(totalUsage, synthesisUsage);

    onEvent?.({
      type: 'done',
      response: synthesisContent,
      rounds: round,
      usage: totalUsage,
    });

    return { response: synthesisContent, rounds: round, usage: totalUsage };
  }
}
