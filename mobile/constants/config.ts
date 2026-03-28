import { Platform } from "react-native";

// Use ngrok for remote testing, local IP for same-network
const NGROK_URL = "https://ebf3-2405-201-a800-c045-a970-4c09-3512-c162.ngrok-free.app";

export const API_URL = __DEV__ ? NGROK_URL : "https://api.snapcal.ai";

export const WS_URL = __DEV__
  ? NGROK_URL.replace("https://", "wss://") + "/ws/analyze"
  : "wss://api.snapcal.ai/ws/analyze";

export const COLORS = {
  background: "#FFFFFF",
  card: "#F8F9FA",
  cardShadow: "rgba(0,0,0,0.08)",
  primary: "#1A1A1A",
  secondary: "#6B7280",
  accent: "#FF5A2D",
  protein: "#EF4444",
  carbs: "#D97706",
  fat: "#3B82F6",
  success: "#22C55E",
  warning: "#EF4444",
} as const;
