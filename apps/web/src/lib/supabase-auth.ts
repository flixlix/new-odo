import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import type {
  AccountSession,
  AuthResult,
  OAuthProvider,
  WebAuthSession,
} from "./auth-session";
import type { WebConfig } from "./config";

function toAccountSession(session: Session | null): AccountSession | null {
  if (!session?.user) {
    return null;
  }
  return {
    accountId: session.user.id,
    email: session.user.email ?? null,
  };
}

export function createSupabaseAuthSession(
  client: SupabaseClient,
  options: { redirectTo: string },
): WebAuthSession {
  return {
    async getSession() {
      const { data } = await client.auth.getSession();
      return toAccountSession(data.session);
    },
    onChange(listener) {
      const { data } = client.auth.onAuthStateChange((_event, session) => {
        listener(toAccountSession(session));
      });
      return () => {
        data.subscription.unsubscribe();
      };
    },
    async signInWithOAuth(provider: OAuthProvider): Promise<AuthResult> {
      const { error } = await client.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: options.redirectTo,
          skipBrowserRedirect: false,
        },
      });
      return { error: error?.message ?? null };
    },
    async sendEmailOtp(email: string): Promise<AuthResult> {
      const { error } = await client.auth.signInWithOtp({
        email: email.trim(),
        options: {
          shouldCreateUser: true,
        },
      });
      return { error: error?.message ?? null };
    },
    async verifyEmailOtp(email: string, token: string): Promise<AuthResult> {
      const { error } = await client.auth.verifyOtp({
        email: email.trim(),
        token: token.trim(),
        type: "email",
      });
      return { error: error?.message ?? null };
    },
    async signOut() {
      await client.auth.signOut();
    },
    async getAccessToken() {
      const { data } = await client.auth.getSession();
      return data.session?.access_token ?? null;
    },
  };
}

export async function ensureRiderRow(
  client: SupabaseClient,
  accountId: string,
): Promise<void> {
  const { error } = await client.from("riders").upsert(
    { id: accountId },
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (error) {
    throw new Error(error.message);
  }
}

export function createConfiguredSupabaseClient(
  config: Pick<WebConfig, "supabaseUrl" | "supabaseAnonKey">,
): SupabaseClient | null {
  if (!config.supabaseUrl || !config.supabaseAnonKey) {
    return null;
  }
  return createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: "pkce",
    },
  });
}
