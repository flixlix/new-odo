import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";

export type AuthResult =
  | { ok: true; accountId: string }
  | { ok: false; reason: "missing" | "invalid" };

export type AuthVerifier = {
  verify(authorizationHeader: string | undefined): Promise<AuthResult>;
};

function accountIdFromPayload(payload: JWTPayload): string | null {
  if (typeof payload.sub === "string" && payload.sub.length > 0) {
    return payload.sub;
  }
  return null;
}

export function createJwtAuthVerifier(options: {
  jwtSecret?: string;
  jwksUrl?: string;
  allowDevBearer?: boolean;
}): AuthVerifier {
  const secret = options.jwtSecret
    ? new TextEncoder().encode(options.jwtSecret)
    : null;
  const jwks = options.jwksUrl
    ? createRemoteJWKSet(new URL(options.jwksUrl))
    : null;
  const allowDevBearer = options.allowDevBearer ?? false;

  return {
    async verify(authorizationHeader) {
      if (!authorizationHeader?.startsWith("Bearer ")) {
        return { ok: false, reason: "missing" };
      }
      const token = authorizationHeader.slice("Bearer ".length).trim();
      if (!token) {
        return { ok: false, reason: "missing" };
      }

      if (allowDevBearer && token === "dev-local") {
        return { ok: true, accountId: "dev-local" };
      }

      try {
        if (secret) {
          const { payload } = await jwtVerify(token, secret);
          const accountId = accountIdFromPayload(payload);
          if (!accountId) {
            return { ok: false, reason: "invalid" };
          }
          return { ok: true, accountId };
        }
        if (!jwks) {
          return { ok: false, reason: "invalid" };
        }
        const { payload } = await jwtVerify(token, jwks);
        const accountId = accountIdFromPayload(payload);
        if (!accountId) {
          return { ok: false, reason: "invalid" };
        }
        return { ok: true, accountId };
      } catch {
        return { ok: false, reason: "invalid" };
      }
    },
  };
}
