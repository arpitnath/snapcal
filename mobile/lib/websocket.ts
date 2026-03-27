import { WS_URL } from "@/constants/config";
import { getToken } from "./auth";

export interface IdentifiedItem {
  name: string;
  estimated_weight_g: number;
  quantity?: number;
  bounding_box?: number[];
  confidence?: string;
}

export interface EnrichedItem extends IdentifiedItem {
  matched_to: string | null;
  source: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface AnalysisCompleteData {
  meal_summary: string;
  items: EnrichedItem[];
  total_calories: number;
  total_protein_g: number;
  total_carbs_g: number;
  total_fat_g: number;
  scale_references_used: string;
}

export type ServerEvent =
  | { type: "thinking"; status: string }
  | { type: "tool_use"; name: string; status: "started" | "completed" }
  | { type: "items_identified"; items: IdentifiedItem[] }
  | { type: "analysis_complete"; data: AnalysisCompleteData }
  | { type: "text_done"; content: string }
  | { type: "error"; message: string };

type Callbacks = {
  onThinking?: (status: string) => void;
  onToolUse?: (name: string, status: "started" | "completed") => void;
  onItemsIdentified?: (items: IdentifiedItem[]) => void;
  onAnalysisComplete?: (data: AnalysisCompleteData) => void;
  onDone?: (content: string) => void;
  onError?: (message: string) => void;
};

export function createAnalysisSocket(callbacks: Callbacks) {
  let ws: WebSocket | null = null;

  async function connect() {
    const token = await getToken();
    if (!token) {
      callbacks.onError?.("Not authenticated");
      return;
    }

    ws = new WebSocket(WS_URL);

    ws.onopen = () => {
      ws?.send(JSON.stringify({ type: "auth", token }));
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data as string) as ServerEvent;
      switch (data.type) {
        case "thinking":
          callbacks.onThinking?.(data.status);
          break;
        case "tool_use":
          callbacks.onToolUse?.(data.name, data.status);
          break;
        case "items_identified":
          callbacks.onItemsIdentified?.(data.items);
          break;
        case "analysis_complete":
          callbacks.onAnalysisComplete?.(data.data);
          break;
        case "text_done":
          callbacks.onDone?.(data.content);
          break;
        case "error":
          callbacks.onError?.(data.message);
          break;
      }
    };

    ws.onerror = () => {
      callbacks.onError?.("WebSocket connection error");
    };

    ws.onclose = () => {};
  }

  function sendPhoto(photoBase64: string) {
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "analyze", photo: photoBase64 }));
    }
  }

  function close() {
    ws?.close();
    ws = null;
  }

  return { connect, sendPhoto, close };
}
