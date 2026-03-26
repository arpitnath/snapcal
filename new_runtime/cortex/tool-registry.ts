import type { ToolDefinition, ToolExecutorFn } from './types.js';

interface RegisteredTool {
  definition: ToolDefinition;
  executor: ToolExecutorFn;
}

export class ToolRegistry {
  private readonly tools = new Map<string, RegisteredTool>();

  register(definition: ToolDefinition, executor: ToolExecutorFn): void {
    this.tools.set(definition.name, { definition, executor });
  }

  unregister(name: string): void {
    this.tools.delete(name);
  }

  getDefinitions(): ToolDefinition[] {
    return [...this.tools.values()].map((t) => t.definition);
  }

  getExecutor(name: string): ToolExecutorFn | undefined {
    return this.tools.get(name)?.executor;
  }

  has(name: string): boolean {
    return this.tools.has(name);
  }

  clear(): void {
    this.tools.clear();
  }

  toExecutorFn(): ToolExecutorFn {
    return async (name, args, signal) => {
      const executor = this.getExecutor(name);
      if (!executor) {
        throw new Error(`Unknown tool: ${name}`);
      }
      return executor(name, args, signal);
    };
  }
}
