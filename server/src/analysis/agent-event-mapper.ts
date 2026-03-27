import type { AgentEvent } from '../agents/types.js';

export type ServerMessage =
  | { type: 'text_delta'; content: string }
  | { type: 'thinking'; status: string }
  | { type: 'tool_use'; name: string; status: 'started' | 'completed' }
  | { type: 'text_done'; content: string }
  | { type: 'error'; message: string };

export function mapAgentEvent(
  event: AgentEvent,
  emit: (msg: ServerMessage) => void,
): void {
  switch (event.type) {
    case 'text_delta':
      emit({ type: 'text_delta', content: event.text });
      break;
    case 'tool_call':
      emit({ type: 'tool_use', name: event.name, status: 'started' });
      break;
    case 'tool_result':
      emit({ type: 'tool_use', name: event.name, status: 'completed' });
      break;
    case 'status':
      emit({ type: 'thinking', status: event.message });
      break;
  }
}
