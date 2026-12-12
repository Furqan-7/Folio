import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError, loadToken, setToken } from "./api";
import { flushQueued } from "./session";
import type { PublicUser } from "./types";

interface AuthValue {
  user: PublicUser | null;
  ready: boolean;
  /** True when the last check couldn't reach the API: the app keeps the saved session and works offline. */
  offline: boolean;
  signIn(email: string, password: string): Promise<void>;
  signUp(name: string, email: string, password: string): Promise<void>;
  signInWithGoogle(idToken: string): Promise<void>;
  signOut(): Promise<void>;
  refresh(): Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);
type AuthReply = { user: PublicUser; token?: string };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);

  const refresh = useCallback(async () => {
    const token = await loadToken();
    if (!token) {
      setUser(null);
      setReady(true);
      return;
    }
    try {
      const { user: me } = await api<{ user: PublicUser | null }>("/auth/me");
      if (!me) await setToken(null);
      setUser(me);
      setOffline(false);
      if (me) void flushQueued();
    } catch (e) {
      // Offline: keep the session; downloaded books still open.
      if (e instanceof ApiError && e.status === 0) setOffline(true);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const accept = useCallback(async (reply: AuthReply) => {
    if (!reply.token) throw new ApiError("Sign-in didn't return a session. Update the app and try again.", 500);
    await setToken(reply.token);
    setUser(reply.user);
    setOffline(false);
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      user,
      ready,
      offline,
      refresh,
      signIn: async (email, password) => accept(await api<AuthReply>("/auth/signin", { body: { email, password } })),
      signUp: async (name, email, password) => accept(await api<AuthReply>("/auth/signup", { body: { name, email, password } })),
      signInWithGoogle: async (idToken) => accept(await api<AuthReply>("/auth/google/id-token", { body: { idToken } })),
      signOut: async () => {
        await api("/auth/signout", { body: {} }).catch(() => undefined);
        await setToken(null);
        setUser(null);
      },
    }),
    [user, ready, offline, refresh, accept],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const v = useContext(AuthContext);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
}
