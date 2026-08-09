import { describe, expect, it } from "vitest";
import { resolveSupabaseJwksUrl } from "./supabase-auth-env.js";

describe("resolveSupabaseJwksUrl", () => {
  it("prefers an explicit JWKS URL", () => {
    expect(
      resolveSupabaseJwksUrl({
        SUPABASE_JWKS_URL: "https://example.test/jwks.json",
        SUPABASE_URL: "https://proj.supabase.co",
      }),
    ).toBe("https://example.test/jwks.json");
  });

  it("derives JWKS from SUPABASE_URL for dogfood", () => {
    expect(
      resolveSupabaseJwksUrl({
        SUPABASE_URL: "https://abcd.supabase.co/",
      }),
    ).toBe("https://abcd.supabase.co/auth/v1/.well-known/jwks.json");
  });

  it("returns undefined when neither is set", () => {
    expect(resolveSupabaseJwksUrl({})).toBeUndefined();
  });
});
