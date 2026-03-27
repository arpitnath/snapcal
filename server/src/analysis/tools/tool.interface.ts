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
