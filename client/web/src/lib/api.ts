import type { DailySummary, Meal, UserProfile, WeekSummary } from "./types";
import { mockMeals, mockProfile, mockSummary, mockWeekSummary } from "./mock-data";

const BASE = "http://localhost:3000/api";
const WS_URL = "ws://localhost:3000/ws/analyze";

async function fetchApi<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  return res.json();
}

// WebSocket streaming types
export type ServerMessage =
  | { type: "text_delta"; content: string }
  | { type: "thinking"; status: string }
  | { type: "tool_use"; name: string; status: "started" | "completed" }
  | { type: "text_done"; content: string }
  | { type: "error"; message: string };

export function createAnalysisSocket(
  onMessage: (msg: ServerMessage) => void,
  onClose?: () => void,
): {
  analyze: (photo: string) => void;
  send: (message: string) => void;
  close: () => void;
  ready: Promise<void>;
} {
  const ws = new WebSocket(WS_URL);

  const ready = new Promise<void>((resolve, reject) => {
    ws.onopen = () => resolve();
    ws.onerror = () => reject(new Error("WebSocket connection failed"));
  });

  ws.onmessage = (event) => {
    try {
      const msg: ServerMessage = JSON.parse(event.data);
      onMessage(msg);
    } catch {
      // ignore malformed messages
    }
  };

  ws.onclose = () => onClose?.();

  return {
    analyze: (photo: string) => ws.send(JSON.stringify({ type: "analyze", photo })),
    send: (message: string) => ws.send(JSON.stringify({ type: "message", content: message })),
    close: () => ws.close(),
    ready,
  };
}

// REST API (for non-streaming endpoints)
export const api = {
  getMeals: async (date?: string): Promise<Meal[]> => {
    try {
      const d = date || new Date().toISOString().split("T")[0];
      return await fetchApi(`/meals?date=${d}`);
    } catch {
      return mockMeals;
    }
  },

  getMeal: async (id: string): Promise<Meal | null> => {
    try {
      return await fetchApi(`/meals/${id}`);
    } catch {
      return mockMeals.find((m) => m.id === id) || null;
    }
  },

  deleteMeal: async (id: string) => {
    try {
      return await fetchApi(`/meals/${id}`, { method: "DELETE" });
    } catch {
      return { status: "deleted" };
    }
  },

  getSummary: async (date?: string): Promise<DailySummary> => {
    try {
      const d = date || new Date().toISOString().split("T")[0];
      return await fetchApi(`/summary?date=${d}`);
    } catch {
      return mockSummary;
    }
  },

  getWeekSummary: async (): Promise<WeekSummary> => {
    try {
      return await fetchApi("/summary/week");
    } catch {
      return mockWeekSummary;
    }
  },

  getProfile: async (): Promise<UserProfile> => {
    try {
      return await fetchApi("/profile");
    } catch {
      return mockProfile;
    }
  },

  updateProfile: async (data: Partial<UserProfile>) => {
    try {
      return await fetchApi("/profile", { method: "PUT", body: JSON.stringify(data) });
    } catch {
      return { status: "updated" };
    }
  },
};
