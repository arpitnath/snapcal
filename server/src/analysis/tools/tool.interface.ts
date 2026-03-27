/** Safely extract a string from an unknown args value */
export function argStr(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

/** Safely extract a number from an unknown args value */
export function argNum(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export interface SnapCalTool {
  readonly name: string;
  readonly description: string;
  readonly parameters: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
  execute(
    userId: string,
    args: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<string>;
}
