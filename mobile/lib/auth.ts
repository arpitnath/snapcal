import * as SecureStore from "expo-secure-store";
import { API_URL } from "@/constants/config";

const TOKEN_KEY = "snapcal_token";
const USER_KEY = "snapcal_user";

export type User = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: "user" | "coach";
  dailyCalorieTarget: number;
  proteinTargetPct: number;
  carbsTargetPct: number;
  fatTargetPct: number;
  region: string;
  cookingStyle: string;
  currentWeight: number | null;
  streakCount: number;
};

type AuthResponse = {
  accessToken: string;
  user: User;
};

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function getUser(): Promise<User | null> {
  const raw = await SecureStore.getItemAsync(USER_KEY);
  return raw ? JSON.parse(raw) : null;
}

async function saveAuth(data: AuthResponse) {
  await SecureStore.setItemAsync(TOKEN_KEY, data.accessToken);
  await SecureStore.setItemAsync(USER_KEY, JSON.stringify(data.user));
}

export async function clearAuth() {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(USER_KEY);
}

export async function register(data: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}): Promise<AuthResponse> {
  const res = await fetch(`${API_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Registration failed");
  }
  const result: AuthResponse = await res.json();
  await saveAuth(result);
  return result;
}

export async function login(
  email: string,
  password: string
): Promise<AuthResponse> {
  const res = await fetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Login failed");
  }
  const result: AuthResponse = await res.json();
  await saveAuth(result);
  return result;
}

export async function logout() {
  const token = await getToken();
  if (token) {
    fetch(`${API_URL}/api/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }
  await clearAuth();
}

export async function fetchWithAuth(
  path: string,
  options: RequestInit = {}
): Promise<Response> {
  const token = await getToken();
  return fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
}
