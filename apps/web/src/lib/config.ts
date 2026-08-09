export type WebConfig = {
  supabaseUrl: string | null;
  supabaseAnonKey: string | null;
  generateBaseUrl: string;
  mapStyleUrl: string;
  authRequired: boolean;
};

export function getWebConfig(): WebConfig {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || null;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || null;
  return {
    supabaseUrl,
    supabaseAnonKey,
    generateBaseUrl:
      import.meta.env.VITE_GENERATE_BASE_URL || "http://localhost:8787",
    mapStyleUrl:
      import.meta.env.VITE_MAP_STYLE_URL ||
      "https://tiles.openfreemap.org/styles/liberty",
    authRequired: Boolean(supabaseUrl && supabaseAnonKey),
  };
}
