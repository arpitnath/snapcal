export interface ToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export type ToolExecutorFn = (
  name: string,
  args: Record<string, unknown>,
  signal?: AbortSignal,
) => Promise<string>;

/** Identified food item with position (emitted before full analysis) */
export interface IdentifiedItem {
  name: string;
  estimated_weight_g: number;
}

/** Events emitted by agents during execution */
export type AgentEvent =
  | { type: 'text_delta'; text: string }
  | { type: 'tool_call'; name: string; args: Record<string, unknown> }
  | { type: 'tool_result'; name: string; result: string; success: boolean }
  | { type: 'items_identified'; items: IdentifiedItem[] }
  | { type: 'analysis_complete'; data: Record<string, unknown> }
  | { type: 'done'; response: string };

export interface ProviderMessage {
  role: 'user' | 'assistant';
  content: string;
  imageBase64?: string;
  imageMimeType?: string;
}
