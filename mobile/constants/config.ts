import { Platform } from "react-native";

// Android emulator uses 10.0.2.2, iOS physical device uses Mac's local IP
const DEV_HOST = Platform.OS === "android" ? "10.0.2.2" : "192.168.29.41";

export const API_URL = __DEV__
  ? `http://${DEV_HOST}:3000`
  : "https://api.snapcal.ai";

export const WS_URL = __DEV__
  ? `ws://${DEV_HOST}:3000/ws/analyze`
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
