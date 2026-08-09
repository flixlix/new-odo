export function resolveSupabaseJwksUrl(env: {
  SUPABASE_JWKS_URL?: string;
  SUPABASE_URL?: string;
}): string | undefined {
  const explicit = env.SUPABASE_JWKS_URL?.trim();
  if (explicit) {
    return explicit;
  }
  const base = env.SUPABASE_URL?.trim().replace(/\/$/, "");
  if (!base) {
    return undefined;
  }
  return `${base}/auth/v1/.well-known/jwks.json`;
}
