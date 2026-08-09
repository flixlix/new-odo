export type AccountSession = {
  accountId: string;
  email: string | null;
};

export type OAuthProvider = "apple" | "google";

export type AuthResult = {
  error: string | null;
};

export type WebAuthSession = {
  getSession(): Promise<AccountSession | null>;
  onChange(listener: (session: AccountSession | null) => void): () => void;
  signInWithOAuth(provider: OAuthProvider): Promise<AuthResult>;
  sendEmailOtp(email: string): Promise<AuthResult>;
  verifyEmailOtp(email: string, token: string): Promise<AuthResult>;
  signOut(): Promise<void>;
  getAccessToken(): Promise<string | null>;
};

export type MemoryAuthSessionOptions = {
  session?: AccountSession | null;
  accessToken?: string | null;
  otpCode?: string;
};

export function createMemoryAuthSession(
  options: MemoryAuthSessionOptions = {},
): WebAuthSession {
  let session = options.session ?? null;
  let accessToken = options.accessToken ?? null;
  const otpCode = options.otpCode ?? "123456";
  const listeners = new Set<(session: AccountSession | null) => void>();
  let pendingEmail: string | null = null;

  function publish(next: AccountSession | null) {
    session = next;
    for (const listener of listeners) {
      listener(session);
    }
  }

  return {
    async getSession() {
      return session;
    },
    onChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async signInWithOAuth(provider) {
      publish({
        accountId: `${provider}-account`,
        email: `${provider}@odo.bike`,
      });
      accessToken = `${provider}-token`;
      return { error: null };
    },
    async sendEmailOtp(email) {
      const trimmed = email.trim();
      if (!trimmed.includes("@")) {
        return { error: "Enter a valid email." };
      }
      pendingEmail = trimmed;
      return { error: null };
    },
    async verifyEmailOtp(email, token) {
      if (!pendingEmail || pendingEmail !== email.trim()) {
        return { error: "Request a code before verifying." };
      }
      if (token.trim() !== otpCode) {
        return { error: "That code is incorrect." };
      }
      publish({
        accountId: "email-account",
        email: pendingEmail,
      });
      accessToken = "email-token";
      pendingEmail = null;
      return { error: null };
    },
    async signOut() {
      accessToken = null;
      publish(null);
    },
    async getAccessToken() {
      return accessToken;
    },
  };
}
