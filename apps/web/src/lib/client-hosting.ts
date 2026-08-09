export const PRODUCT_WEB_HOSTNAME = "app.odo.bike";
export const MARKETING_APEX_HOSTNAME = "odo.bike";
export const GENERATION_HOSTNAME = "generate.odo.bike";
export const IOS_BUNDLE_ID = "com.odo.bike";

export const VERCEL_PRODUCT_WEB_ENV_KEYS = [
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_ANON_KEY",
  "VITE_GENERATE_BASE_URL",
] as const;

export type VercelProductWebEnvKey = (typeof VERCEL_PRODUCT_WEB_ENV_KEYS)[number];

export function isVercelProductWebEnvKey(
  key: string,
): key is VercelProductWebEnvKey {
  return (VERCEL_PRODUCT_WEB_ENV_KEYS as readonly string[]).includes(key);
}
