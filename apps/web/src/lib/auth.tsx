import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { getWebConfig } from "./config";

type AuthState = {
  client: SupabaseClient | null;
  session: Session | null;
  loading: boolean;
  configured: boolean;
  signInWithOtp: (email: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  getAccessToken: () => Promise<string | null>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const config = getWebConfig();
  const [client] = useState(() => {
    if (!config.supabaseUrl || !config.supabaseAnonKey) {
      return null;
    }
    return createClient(config.supabaseUrl, config.supabaseAnonKey);
  });
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(client));

  useEffect(() => {
    if (!client) {
      setLoading(false);
      return;
    }
    let mounted = true;
    void client.auth.getSession().then(({ data }) => {
      if (mounted) {
        setSession(data.session);
        setLoading(false);
      }
    });
    const { data: sub } = client.auth.onAuthStateChange((_event, next) => {
      setSession(next);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [client]);

  const value: AuthState = {
    client,
    session,
    loading,
    configured: Boolean(client),
    async signInWithOtp(email) {
      if (!client) {
        return { error: "Supabase is not configured." };
      }
      const { error } = await client.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: true },
      });
      return { error: error?.message ?? null };
    },
    async signOut() {
      if (client) {
        await client.auth.signOut();
      }
    },
    async getAccessToken() {
      if (!client) {
        return null;
      }
      const { data } = await client.auth.getSession();
      return data.session?.access_token ?? null;
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
