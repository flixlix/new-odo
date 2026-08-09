import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { riderFromAccount, type Rider } from "@odo-bike/domain";
import type {
  AccountSession,
  AuthResult,
  OAuthProvider,
  WebAuthSession,
} from "./auth-session";
import { getWebConfig } from "./config";
import {
  createConfiguredSupabaseClient,
  createSupabaseAuthSession,
} from "./supabase-auth";

export type AuthContextValue = {
  session: AccountSession | null;
  rider: Rider | null;
  loading: boolean;
  configured: boolean;
  supabase: SupabaseClient | null;
  signInWithOAuth: (provider: OAuthProvider) => Promise<AuthResult>;
  sendEmailOtp: (email: string) => Promise<AuthResult>;
  verifyEmailOtp: (email: string, token: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  getAccessToken: () => Promise<string | null>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const unavailable: AuthResult = {
  error: "Supabase Auth is not configured.",
};

export type AuthProviderProps = {
  children: ReactNode;
  accountAuth?: WebAuthSession | null;
};

export function AuthProvider({ children, accountAuth }: AuthProviderProps) {
  const config = getWebConfig();
  const supabaseUrl = config.supabaseUrl;
  const supabaseAnonKey = config.supabaseAnonKey;
  const authRedirectTo = config.authRedirectTo;
  const client = useMemo(() => {
    if (accountAuth !== undefined) {
      return null;
    }
    return createConfiguredSupabaseClient({
      supabaseUrl,
      supabaseAnonKey,
    });
  }, [accountAuth, supabaseUrl, supabaseAnonKey]);
  const sessionApi = useMemo(() => {
    if (accountAuth !== undefined) {
      return accountAuth;
    }
    if (!client) {
      return null;
    }
    return createSupabaseAuthSession(client, {
      redirectTo: authRedirectTo,
    });
  }, [accountAuth, client, authRedirectTo]);

  const [session, setSession] = useState<AccountSession | null>(null);
  const [loading, setLoading] = useState(Boolean(sessionApi));

  useEffect(() => {
    if (!sessionApi) {
      setSession(null);
      setLoading(false);
      return;
    }

    let mounted = true;
    setLoading(true);

    void sessionApi.getSession().then((next) => {
      if (!mounted) {
        return;
      }
      setSession(next);
      setLoading(false);
    });

    const unsubscribe = sessionApi.onChange((next) => {
      setSession(next);
      setLoading(false);
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [sessionApi]);

  const rider: Rider | null = session
    ? riderFromAccount(session.accountId)
    : null;

  const value: AuthContextValue = {
    session,
    rider,
    loading,
    configured: Boolean(sessionApi),
    supabase: client,
    async signInWithOAuth(provider) {
      if (!sessionApi) {
        return unavailable;
      }
      return sessionApi.signInWithOAuth(provider);
    },
    async sendEmailOtp(email) {
      if (!sessionApi) {
        return unavailable;
      }
      return sessionApi.sendEmailOtp(email);
    },
    async verifyEmailOtp(email, token) {
      if (!sessionApi) {
        return unavailable;
      }
      return sessionApi.verifyEmailOtp(email, token);
    },
    async signOut() {
      if (sessionApi) {
        await sessionApi.signOut();
      }
    },
    async getAccessToken() {
      return sessionApi ? sessionApi.getAccessToken() : null;
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
