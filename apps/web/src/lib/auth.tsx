import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { riderFromAccount, type Rider } from "@odo-bike/domain";
import type { AccountSession, WebAuthSession } from "./auth-session";
import { getWebConfig } from "./config";
import {
  createConfiguredSupabaseClient,
  createSupabaseAuthSession,
  ensureRiderRow,
} from "./supabase-auth";

export type AuthContextValue = {
  session: AccountSession | null;
  rider: Rider | null;
  loading: boolean;
  configured: boolean;
  auth: WebAuthSession | null;
  getAccessToken: () => Promise<string | null>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export type AuthProviderProps = {
  children: ReactNode;
  authSession?: WebAuthSession | null;
};

export function AuthProvider({ children, authSession }: AuthProviderProps) {
  const config = getWebConfig();
  const supabaseUrl = config.supabaseUrl;
  const supabaseAnonKey = config.supabaseAnonKey;
  const authRedirectTo = config.authRedirectTo;
  const client = useMemo(
    () =>
      createConfiguredSupabaseClient({
        supabaseUrl,
        supabaseAnonKey,
      }),
    [supabaseUrl, supabaseAnonKey],
  );
  const auth = useMemo(() => {
    if (authSession !== undefined) {
      return authSession;
    }
    if (!client) {
      return null;
    }
    return createSupabaseAuthSession(client, {
      redirectTo: authRedirectTo,
    });
  }, [authSession, client, authRedirectTo]);

  const [session, setSession] = useState<AccountSession | null>(null);
  const [loading, setLoading] = useState(Boolean(auth));
  const [rider, setRider] = useState<Rider | null>(null);

  useEffect(() => {
    if (!auth) {
      setSession(null);
      setRider(null);
      setLoading(false);
      return;
    }

    let mounted = true;
    setLoading(true);

    void auth.getSession().then((next) => {
      if (!mounted) {
        return;
      }
      setSession(next);
      setLoading(false);
    });

    const unsubscribe = auth.onChange((next) => {
      setSession(next);
      setLoading(false);
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [auth]);

  useEffect(() => {
    if (!session) {
      setRider(null);
      return;
    }

    const nextRider = riderFromAccount(session.accountId);
    setRider(nextRider);

    if (!client) {
      return;
    }

    void ensureRiderRow(client, session.accountId).catch(() => {
      // Rider row may already exist; shell still treats Account as signed in.
    });
  }, [client, session]);

  const value: AuthContextValue = {
    session,
    rider,
    loading,
    configured: Boolean(auth),
    auth,
    getAccessToken: async () => (auth ? auth.getAccessToken() : null),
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
