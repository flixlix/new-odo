import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  GENERATION_HOSTNAME,
  IOS_BUNDLE_ID,
  MARKETING_APEX_HOSTNAME,
  PRODUCT_WEB_HOSTNAME,
  VERCEL_PRODUCT_WEB_ENV_KEYS,
  isVercelProductWebEnvKey,
} from "./client-hosting";

const webRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");
const repoRoot = join(webRoot, "../..");

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

describe("client hosting contract (ADR-0004)", () => {
  it("names product web, marketing apex, and generation hostnames separately", () => {
    expect(PRODUCT_WEB_HOSTNAME).toBe("app.odo.bike");
    expect(MARKETING_APEX_HOSTNAME).toBe("odo.bike");
    expect(GENERATION_HOSTNAME).toBe("generate.odo.bike");
    expect(PRODUCT_WEB_HOSTNAME).not.toBe(MARKETING_APEX_HOSTNAME);
    expect(PRODUCT_WEB_HOSTNAME).not.toBe(GENERATION_HOSTNAME);
  });

  it("requires Supabase + generation-service URL env keys for Vercel prod/preview", () => {
    expect([...VERCEL_PRODUCT_WEB_ENV_KEYS]).toEqual([
      "VITE_SUPABASE_URL",
      "VITE_SUPABASE_ANON_KEY",
      "VITE_GENERATE_BASE_URL",
    ]);
    expect(isVercelProductWebEnvKey("VITE_GENERATE_BASE_URL")).toBe(true);
    expect(isVercelProductWebEnvKey("GRAPHHOPPER_URL")).toBe(false);
  });

  it("wires apps/web vercel.json for a dedicated Vite SPA project", () => {
    const vercel = readJson(join(webRoot, "vercel.json")) as {
      framework?: string;
      installCommand?: string;
      buildCommand?: string;
      outputDirectory?: string;
      ignoreCommand?: string;
      rewrites?: Array<{ source: string; destination: string }>;
    };

    expect(vercel.framework).toBe("vite");
    expect(vercel.installCommand).toBe(
      "pnpm install --filter @odo-bike/web...",
    );
    expect(vercel.buildCommand).toBe(
      "pnpm turbo run build --filter=@odo-bike/web",
    );
    expect(vercel.outputDirectory).toBe("dist");
    expect(vercel.ignoreCommand).toBe("npx turbo-ignore @odo-bike/web");
    expect(vercel.rewrites).toEqual([
      { source: "/((?!assets/).*)", destination: "/index.html" },
    ]);
  });

  it("keeps GitHub Actions checks-only with no client deploy jobs", () => {
    const workflowsDir = join(repoRoot, ".github/workflows");
    for (const name of ["ci.yml", "release.yml", "changesets-pr.yml"]) {
      const yaml = readFileSync(join(workflowsDir, name), "utf8");
      expect(yaml).not.toMatch(/vercel\s+deploy|vercel\s+--prod|amondnet\/vercel-action|actions-cool\/check-user|deploy-web|TestFlight|fastlane|altool|xcrun\s+altool/i);
      expect(yaml).not.toMatch(/\bvercel\b/i);
    }
  });

  it("pins iOS bundle ID for manual TestFlight archives", () => {
    expect(IOS_BUNDLE_ID).toBe("com.odo.bike");
    const pbx = readFileSync(
      join(repoRoot, "apps/ios/Odo.xcodeproj/project.pbxproj"),
      "utf8",
    );
    const matches = [...pbx.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g)].map(
      (m) => m[1],
    );
    expect(matches.length).toBeGreaterThan(0);
    expect(matches.every((id) => id === IOS_BUNDLE_ID)).toBe(true);
  });

  it("documents generation hosting outside Vercel", () => {
    const deployReadme = readFileSync(
      join(repoRoot, "deploy/generation/README.md"),
      "utf8",
    );
    expect(deployReadme).toMatch(/generate\.odo\.bike/);
    expect(deployReadme).not.toMatch(/Vercel/i);

    const envExample = readFileSync(join(webRoot, ".env.example"), "utf8");
    for (const key of VERCEL_PRODUCT_WEB_ENV_KEYS) {
      expect(envExample).toContain(`${key}=`);
    }
    expect(envExample).toContain(`https://${PRODUCT_WEB_HOSTNAME}`);
    expect(envExample).toContain(`https://${GENERATION_HOSTNAME}`);
  });
});
