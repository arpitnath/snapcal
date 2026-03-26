import { WS_URL } from "@/constants/config";
import { getToken } from "./auth";

export type ServerEvent =
  | { type: "text_delta"; content: string }
  | { type: "thinking"; status: string }
  | { type: "tool_use"; name: string; status: "started" | "completed" }
  | { type: "text_done"; content: string }
  | { type: "error"; message: string };

type Callbacks = {
  onTextDelta?: (text: string) => void;
  onThinking?: (status: string) => void;
  onToolUse?: (name: string, status: "started" | "completed") => void;
  onDone?: (fullText: string) => void;
  onError?: (message: string) => void;
};

export function createAnalysisSocket(callbacks: Callbacks) {
  let ws: WebSocket | null = null;
  let authenticated = false;

  async function connect() {
    const token = await getToken();
    if (!token) {
      callbacks.onError?.("Not authenticated");
      return;
    }

    ws = new WebSocket(WS_URL);

    ws.onopen = () => {
      ws?.send(JSON.stringify({ type: "auth", token }));
      authenticated = true;
    };

    ws.onmessage = (event) => {
      const data: ServerEvent = JSON.parse(event.data);
      switch (data.type) {
        case "text_delta":
          callbacks.onTextDelta?.(data.content);
          break;
        case "thinking":
          callbacks.onThinking?.(data.status);
          break;
        case "tool_use":
          callbacks.onToolUse?.(data.name, data.status);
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

    ws.onclose = () => {
      authenticated = false;
    };
  }

  function sendPhoto(photoBase64: string) {
    if (ws?.readyState === WebSocket.OPEN) {
      const token = ""; // Already authenticated
      ws.send(JSON.stringify({ type: "analyze", photo: photoBase64 }));
    }
  }

  function sendMessage(content: string) {
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "message", content }));
    }
  }

  function close() {
    ws?.close();
    ws = null;
  }

  return { connect, sendPhoto, sendMessage, close };
}
