import React, { createContext, useContext, useEffect, useState } from "react";
import { getToken, getUser, clearAuth, type User } from "./auth";

type AuthState = {
  isLoading: boolean;
  isAuthenticated: boolean;
  user: User | null;
  token: string | null;
  setAuth: (user: User, token: string) => void;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthState>({
  isLoading: true,
  isAuthenticated: false,
  user: null,
  token: null,
  setAuth: () => {},
  signOut: async () => {},
  refreshUser: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isLoading, setIsLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [savedToken, savedUser] = await Promise.all([
        getToken(),
        getUser(),
      ]);
      if (savedToken && savedUser) {
        setToken(savedToken);
        setUser(savedUser);
      }
      setIsLoading(false);
    })();
  }, []);

  const setAuth = (user: User, token: string) => {
    setUser(user);
    setToken(token);
  };

  const signOut = async () => {
    await clearAuth();
    setUser(null);
    setToken(null);
  };

  const refreshUser = async () => {
    const savedUser = await getUser();
    if (savedUser) setUser(savedUser);
  };

  return (
    <AuthContext.Provider
      value={{
        isLoading,
        isAuthenticated: !!token,
        user,
        token,
        setAuth,
        signOut,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
