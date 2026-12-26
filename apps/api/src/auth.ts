import { schema } from '@odo/db';
import type { Database } from '@odo/db';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { bearer } from 'better-auth/plugins';

export type AuthOptions = {
  readonly secret: string;
  /** The public address, or `null` to take it from each request. */
  readonly baseUrl: string | null;
  readonly limitAttempts: boolean;
  /** Whether a proxy in front of the API says which address was asked for, as Vercel does. */
  readonly behindProxy: boolean;
};

export type Session = { readonly userId: string; readonly name: string; readonly email: string };

export type Auth = {
  readonly handle: (request: Request) => Promise<Response>;
  readonly sessionOf: (headers: Headers) => Promise<Session | null>;
};

/** Email and password. The web app keeps a cookie, the iOS app sends the token from its keychain. */
export const createAuth = (
  database: Database,
  { secret, baseUrl, limitAttempts, behindProxy }: AuthOptions,
): Auth => {
  const auth = betterAuth({
    // The origin check is on by default, except in tests, which should see what riders see.
    advanced: { disableOriginCheck: false, trustedProxyHeaders: behindProxy, useSecureCookies: behindProxy },
    basePath: '/api/auth',
    ...(baseUrl === null ? {} : { baseURL: baseUrl }),
    database: drizzleAdapter(database, { provider: 'pg', schema }),
    emailAndPassword: { autoSignIn: true, enabled: true, minPasswordLength: 8 },
    // Without a base URL it warns that it uses the one of the request, which is what odo wants.
    logger: { level: 'error' },
    plugins: [bearer()],
    rateLimit: { enabled: limitAttempts },
    secret,
    session: { expiresIn: 60 * 60 * 24 * 60, updateAge: 60 * 60 * 24 },
    telemetry: { enabled: false },
    user: { deleteUser: { enabled: true } },
  });
  return {
    handle: async (request) => auth.handler(request),
    sessionOf: async (headers) => {
      const found = await auth.api.getSession({ headers });
      return found === null
        ? null
        : { email: found.user.email, name: found.user.name, userId: found.user.id };
    },
  };
};
