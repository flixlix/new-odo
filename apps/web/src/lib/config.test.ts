import { describe, expect, it } from "vitest";
import { getWebConfig } from "./config";

describe("getWebConfig", () => {
  it("requires auth only when Supabase URL and anon key are both set", () => {
    expect(
      getWebConfig({
        VITE_SUPABASE_URL: "https://example.supabase.co",
        VITE_SUPABASE_ANON_KEY: "anon",
      }).authRequired,
    ).toBe(true);

    expect(
      getWebConfig({
        VITE_SUPABASE_URL: "https://example.supabase.co",
      }).authRequired,
    ).toBe(false);
  });

  it("uses an explicit auth redirect when provided", () => {
    expect(
      getWebConfig({
        VITE_AUTH_REDIRECT_TO: "https://app.odo.bike",
      }).authRedirectTo,
    ).toBe("https://app.odo.bike");
  });

  it("defaults generate and Kinetic map style URLs for dogfood", () => {
    const config = getWebConfig({});
    expect(config.generateBaseUrl).toBe("http://localhost:8787");
    expect(config.mapStyleUrl).toBe("/map-style/kinetic.json");
  });
});
