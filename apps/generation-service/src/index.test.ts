import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { GENERATE_PATH } from "@odo-bike/api";
import { createJwtAuthVerifier } from "./auth.js";
import { createFixtureRouter } from "./fixture-router.js";
import { createMemoryRateLimiter } from "./rate-limit.js";
import { createAppServer, getHealth } from "./server.js";

const jwtSecret = "test-supabase-jwt-secret-32chars!!";
const key = new TextEncoder().encode(jwtSecret);

const carnaxideGenerateBody = {
  start: { latitude: 38.72, longitude: -9.24 },
  mood: "Scenic",
  distanceMode: "Auto",
  bikeStyle: "Road",
} as const;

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
  options?: { rateLimit?: number; routerUp?: boolean },
) {
  const router = createFixtureRouter({ up: options?.routerUp ?? true });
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
    const up = createFixtureRouter({ up: true });
    const down = createFixtureRouter({ up: false });
    await expect(getHealth(up)).resolves.toEqual({
      status: "ok",
      graphhopper: "up",
    });
    await expect(getHealth(down)).resolves.toEqual({
      status: "ok",
      graphhopper: "down",
    });
  });

  it("rejects generate without JWT", async () => {
    await withServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}${GENERATE_PATH}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(carnaxideGenerateBody),
      });
      expect(response.status).toBe(401);
      await expect(response.json()).resolves.toMatchObject({
        code: "unauthorized",
        retryable: false,
      });
    });
  });

  it("rejects generate with an invalid JWT", async () => {
    await withServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}${GENERATE_PATH}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer not-a-valid-token",
        },
        body: JSON.stringify(carnaxideGenerateBody),
      });
      expect(response.status).toBe(401);
      await expect(response.json()).resolves.toMatchObject({
        code: "unauthorized",
        retryable: false,
      });
    });
  });

  it("returns a fixture Loop Preview for an authenticated generate", async () => {
    await withServer(async (baseUrl) => {
      const token = await mintToken();
      const response = await fetch(`${baseUrl}${GENERATE_PATH}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(carnaxideGenerateBody),
      });
      expect(response.status).toBe(200);
      const preview = await response.json();
      expect(preview.geometry.type).toBe("LineString");
      expect(preview.geometry.coordinates.length).toBeGreaterThan(10);
      expect(preview.geometry.coordinates[0]).toEqual(
        preview.geometry.coordinates.at(-1),
      );
      expect(preview.distanceMeters).toBe(50_000);
      expect(preview.climbMeters).toBeGreaterThan(0);
      expect(preview.durationSeconds).toBeGreaterThan(0);
      expect(preview.elevation.length).toBe(
        preview.geometry.coordinates.length,
      );
      expect(preview.softDegradeReason).toBeUndefined();
    });
  });

  it("resolves Easy Auto shorter than Hills Auto inside the clamp", async () => {
    await withServer(async (baseUrl) => {
      const token = await mintToken();
      const easy = await fetch(`${baseUrl}${GENERATE_PATH}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...carnaxideGenerateBody,
          mood: "Easy",
          distanceMode: "Auto",
        }),
      });
      const hills = await fetch(`${baseUrl}${GENERATE_PATH}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...carnaxideGenerateBody,
          mood: "Hills",
          distanceMode: "Auto",
        }),
      });
      expect(easy.status).toBe(200);
      expect(hills.status).toBe(200);
      const easyPreview = await easy.json();
      const hillsPreview = await hills.json();
      expect(easyPreview.distanceMeters).toBe(35_000);
      expect(hillsPreview.distanceMeters).toBe(60_000);
      expect(easyPreview.distanceMeters).toBeGreaterThanOrEqual(25_000);
      expect(hillsPreview.distanceMeters).toBeLessThanOrEqual(90_000);
    });
  });

  it("soft-degrades Quiet×Gravel instead of hard-failing", async () => {
    await withServer(async (baseUrl) => {
      const token = await mintToken();
      const response = await fetch(`${baseUrl}${GENERATE_PATH}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...carnaxideGenerateBody,
          mood: "Quiet",
          distanceMode: "Short",
          bikeStyle: "Gravel",
        }),
      });
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({
        softDegradeReason: expect.stringMatching(/Quiet gravel/i),
      });
    });
  });

  it("hard-fails when the router dependency is down", async () => {
    await withServer(
      async (baseUrl) => {
        const token = await mintToken();
        const response = await fetch(`${baseUrl}${GENERATE_PATH}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(carnaxideGenerateBody),
        });
        expect(response.status).toBe(503);
        await expect(response.json()).resolves.toMatchObject({
          code: "dependency_down",
          retryable: true,
        });
      },
      { routerUp: false },
    );
  });

  it("rate limits per Account", async () => {
    await withServer(
      async (baseUrl) => {
        const token = await mintToken("rate-account");
        const first = await fetch(`${baseUrl}${GENERATE_PATH}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(carnaxideGenerateBody),
        });
        const second = await fetch(`${baseUrl}${GENERATE_PATH}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(carnaxideGenerateBody),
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

  it("answers CORS preflight for the web generate client", async () => {
    await withServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}${GENERATE_PATH}`, {
        method: "OPTIONS",
      });
      expect(response.status).toBe(204);
      expect(response.headers.get("access-control-allow-origin")).toBe("*");
      expect(response.headers.get("access-control-allow-headers")).toMatch(
        /authorization/i,
      );
    });
  });
});
