import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { createJwtAuthVerifier } from "./auth.js";
import { createFakeRouter } from "./fake-router.js";
import { generateLoop } from "./generate.js";
import { createMemoryRateLimiter } from "./rate-limit.js";
import { createAppServer, getHealth } from "./server.js";

const jwtSecret = "test-supabase-jwt-secret-32chars!!";
const key = new TextEncoder().encode(jwtSecret);

async function mintToken(sub = "account-1") {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(key);
}

async function withServer(
  handler: (baseUrl: string) => Promise<void>,
  options?: { rateLimit?: number },
) {
  const router = createFakeRouter({ up: true });
  const server = createAppServer({
    router,
    auth: createJwtAuthVerifier({ jwtSecret }),
    rateLimiter: createMemoryRateLimiter({
      limit: options?.rateLimit ?? 30,
      windowMs: 60_000,
    }),
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("expected TCP address");
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    await handler(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

describe("generation-service seam 1", () => {
  it("reports health with GraphHopper dependency status", async () => {
    const up = createFakeRouter({ up: true });
    const down = createFakeRouter({ up: false });
    await expect(getHealth(up)).resolves.toEqual({
      status: "ok",
      graphhopper: "up",
    });
    await expect(getHealth(down)).resolves.toEqual({
      status: "ok",
      graphhopper: "down",
    });
  });

  it("answers CORS preflight for browser generate clients", async () => {
    await withServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/v1/generate`, {
        method: "OPTIONS",
      });
      expect(response.status).toBe(204);
      expect(response.headers.get("access-control-allow-origin")).toBe("*");
      expect(response.headers.get("access-control-allow-headers")).toMatch(
        /authorization/i,
      );
    });
  });

  it("rejects generate without JWT", async () => {
    await withServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/v1/generate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          start: { latitude: 38.72, longitude: -9.24 },
          mood: "Scenic",
          distanceMode: "Auto",
          bikeStyle: "Road",
        }),
      });
      expect(response.status).toBe(401);
      await expect(response.json()).resolves.toMatchObject({
        code: "unauthorized",
        retryable: false,
      });
    });
  });

  it("returns Preview geometry and stats for an authenticated generate", async () => {
    await withServer(async (baseUrl) => {
      const token = await mintToken();
      const response = await fetch(`${baseUrl}/v1/generate`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          start: { latitude: 38.72, longitude: -9.24 },
          mood: "Scenic",
          distanceMode: "Auto",
          bikeStyle: "Road",
        }),
      });
      expect(response.status).toBe(200);
      const preview = await response.json();
      expect(preview.targetDistanceKm).toBe(50);
      expect(preview.regionMode).toBe("inside");
      expect(preview.geometry.type).toBe("LineString");
      expect(preview.geometry.coordinates.length).toBeGreaterThan(10);
      expect(preview.distanceMeters).toBe(50_000);
      expect(preview.elevation.length).toBe(preview.geometry.coordinates.length);
      expect(typeof preview.seed).toBe("string");
    });
  });

  it("produces different geometry for shuffle seeds under the same knobs", async () => {
    const router = createFakeRouter();
    const base = {
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Scenic" as const,
      distanceMode: "Standard" as const,
      bikeStyle: "Road" as const,
    };
    const a = await generateLoop(router, { ...base, seed: "seed-a" });
    const b = await generateLoop(router, { ...base, seed: "seed-b" });
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) {
      expect(a.preview.geometry.coordinates).not.toEqual(
        b.preview.geometry.coordinates,
      );
    }
  });

  it("soft-degrades Quiet×Gravel instead of hard-failing", async () => {
    const router = createFakeRouter();
    const outcome = await generateLoop(router, {
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Quiet",
      distanceMode: "Short",
      bikeStyle: "Gravel",
      seed: "soft",
    });
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.preview.softDegradeReason).toMatch(/Quiet gravel/i);
    }
  });

  it("hard-fails when the router dependency is down", async () => {
    const router = createFakeRouter({ up: false });
    const outcome = await generateLoop(router, {
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Scenic",
      distanceMode: "Auto",
      bikeStyle: "Road",
    });
    expect(outcome).toMatchObject({
      ok: false,
      status: 503,
      error: { code: "dependency_down", retryable: true },
    });
  });

  it("returns unavailable far outside the Service Region", async () => {
    const router = createFakeRouter();
    const outcome = await generateLoop(router, {
      start: { latitude: 40.4, longitude: -3.7 },
      mood: "Scenic",
      distanceMode: "Auto",
      bikeStyle: "Road",
    });
    expect(outcome).toMatchObject({
      ok: false,
      status: 422,
      error: { code: "unavailable", retryable: false },
    });
  });

  it("accepts the local dogfood bearer when configured", async () => {
    const router = createFakeRouter({ up: true });
    const server = createAppServer({
      router,
      auth: createJwtAuthVerifier({ allowDevBearer: true }),
      rateLimiter: createMemoryRateLimiter({ limit: 30, windowMs: 60_000 }),
    });
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("expected TCP address");
    }
    try {
      const response = await fetch(`http://127.0.0.1:${address.port}/v1/generate`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer dev-local",
        },
        body: JSON.stringify({
          start: { latitude: 38.72, longitude: -9.24 },
          mood: "Scenic",
          distanceMode: "Auto",
          bikeStyle: "Road",
        }),
      });
      expect(response.status).toBe(200);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });

  it("rate limits per Account", async () => {
    await withServer(
      async (baseUrl) => {
        const token = await mintToken("rate-account");
        const body = {
          start: { latitude: 38.72, longitude: -9.24 },
          mood: "Scenic",
          distanceMode: "Auto",
          bikeStyle: "Road",
        };
        const first = await fetch(`${baseUrl}/v1/generate`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(body),
        });
        const second = await fetch(`${baseUrl}/v1/generate`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(body),
        });
        expect(first.status).toBe(200);
        expect(second.status).toBe(429);
        await expect(second.json()).resolves.toMatchObject({
          code: "rate_limited",
          retryable: true,
        });
      },
      { rateLimit: 1 },
    );
  });
});
