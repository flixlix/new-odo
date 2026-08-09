export type WebConfig = {
  supabaseUrl: string | null;
  supabaseAnonKey: string | null;
  authRequired: boolean;
  authRedirectTo: string;
  generateBaseUrl: string;
  mapStyleUrl: string;
};

export function getWebConfig(
  env: Record<string, string | undefined> = import.meta.env,
): WebConfig {
  const supabaseUrl = env.VITE_SUPABASE_URL?.trim() || null;
  const supabaseAnonKey = env.VITE_SUPABASE_ANON_KEY?.trim() || null;
  const authRedirectTo =
    env.VITE_AUTH_REDIRECT_TO?.trim() ||
    (typeof window !== "undefined" ? window.location.origin : "http://localhost:5173");

  return {
    supabaseUrl,
    supabaseAnonKey,
    authRequired: Boolean(supabaseUrl && supabaseAnonKey),
    authRedirectTo,
    generateBaseUrl:
      env.VITE_GENERATE_BASE_URL?.trim() || "http://localhost:8787",
    mapStyleUrl:
      env.VITE_MAP_STYLE_URL?.trim() || "/map-style/kinetic.json",
  };
}
