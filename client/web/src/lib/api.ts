import type { DailySummary, Meal, UserProfile, WeekSummary } from "./types";
import { mockMeals, mockProfile, mockSummary, mockWeekSummary } from "./mock-data";

const BASE = "http://localhost:3000/api";

async function fetchApi<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  return res.json();
}

export interface AgentResponse {
  text: string;
  sessionId: string;
  error?: string;
}

export const api = {
  analyze: async (photoBase64: string): Promise<AgentResponse> => {
    return fetchApi("/analyze", {
      method: "POST",
      body: JSON.stringify({ photo: photoBase64 }),
    });
  },

  confirmMessage: async (message: string, sessionId: string): Promise<AgentResponse> => {
    return fetchApi("/analyze/confirm", {
      method: "POST",
      body: JSON.stringify({ message, sessionId }),
    });
  },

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
