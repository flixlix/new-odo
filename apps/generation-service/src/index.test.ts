import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { GENERATE_PATH } from "@odo-bike/api";
import { createJwtAuthVerifier } from "./auth.js";
import { createFixtureRouter } from "./fixture-router.js";
import { generateLoop } from "./generate.js";
import { createGraphHopperRouter } from "./graphhopper-router.js";
import { createMemoryRateLimiter } from "./rate-limit.js";
import {
  RouterUnavailableError,
  type LoopRouter,
  type RouteLoopRequest,
  type RouteLoopResult,
} from "./router-port.js";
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
  options?: { rateLimit?: number; routerUp?: boolean; router?: LoopRouter },
) {
  const router =
    options?.router ??
    createFixtureRouter({ up: options?.routerUp ?? true });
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

function recordedGraphHopperFetch(paths: {
  healthOk?: boolean;
  route?: unknown;
}): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/health")) {
      return new Response(null, { status: paths.healthOk === false ? 503 : 200 });
    }
    if (url.endsWith("/route") && init?.method === "POST") {
      if (!paths.route) {
        return new Response("down", { status: 503 });
      }
      return new Response(JSON.stringify(paths.route), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response("not found", { status: 404 });
  }) as typeof fetch;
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

  it("returns a scored Loop Preview for an authenticated in-region generate", async () => {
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
      expect(preview.distanceMeters).toBeGreaterThan(0);
      expect(preview.climbMeters).toBeGreaterThan(0);
      expect(preview.durationSeconds).toBeGreaterThan(0);
      expect(preview.elevation.length).toBe(
        preview.geometry.coordinates.length,
      );
      expect(preview.targetDistanceKm).toBe(50);
      expect(preview.regionMode).toBe("inside");
      expect(typeof preview.seed).toBe("string");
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
      expect(easyPreview.targetDistanceKm).toBe(35);
      expect(hillsPreview.targetDistanceKm).toBe(60);
      expect(easyPreview.distanceMeters).toBe(35_000);
      expect(hillsPreview.distanceMeters).toBe(60_000);
      expect(easyPreview.distanceMeters).toBeGreaterThanOrEqual(25_000);
      expect(hillsPreview.distanceMeters).toBeLessThanOrEqual(90_000);
    });
  });

  it("returns distinct soft-scored Previews for each Mood", async () => {
    const router = createFixtureRouter();
    const base = {
      start: { latitude: 38.72, longitude: -9.24 },
      distanceMode: "Standard" as const,
      bikeStyle: "Road" as const,
      seed: "mood-compare",
    };

    const scenic = await generateLoop(router, { ...base, mood: "Scenic" });
    const quiet = await generateLoop(router, { ...base, mood: "Quiet" });
    const hills = await generateLoop(router, { ...base, mood: "Hills" });
    const easy = await generateLoop(router, { ...base, mood: "Easy" });

    expect(scenic.ok && quiet.ok && hills.ok && easy.ok).toBe(true);
    if (scenic.ok && quiet.ok && hills.ok && easy.ok) {
      expect(hills.preview.climbMeters).toBeGreaterThan(
        easy.preview.climbMeters,
      );
      expect(scenic.preview.geometry.coordinates).not.toEqual(
        quiet.preview.geometry.coordinates,
      );
      expect(
        new Set([
          scenic.preview.climbMeters,
          quiet.preview.climbMeters,
          hills.preview.climbMeters,
          easy.preview.climbMeters,
        ]).size,
      ).toBeGreaterThan(1);
    }
  });

  it("soft-degrades thin Quiet×Gravel matches instead of hard-failing", async () => {
    const router = createFixtureRouter();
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
      expect(outcome.preview.regionMode).toBe("inside");
    }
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

  it("returns unavailable far outside the Service Region", async () => {
    const router = createFixtureRouter();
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

  it("returns best-effort near the Service Region edge", async () => {
    const router = createFixtureRouter();
    const outcome = await generateLoop(router, {
      start: { latitude: 42.4, longitude: -8.0 },
      mood: "Scenic",
      distanceMode: "Short",
      bikeStyle: "Road",
      seed: "edge",
    });
    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.preview.regionMode).toBe("best_effort");
    }
  });

  it("routes GraphHopper round_trip with bike-style hard filter and mood custom_model", async () => {
    let posted: unknown;
    const router = createGraphHopperRouter({
      baseUrl: "http://graphhopper.test",
      fetch: (async (_input, init) => {
        posted = JSON.parse(String(init?.body));
        return new Response(
          JSON.stringify({
            paths: [
              {
                distance: 49_500,
                time: 7_200_000,
                ascend: 610,
                points: {
                  coordinates: [
                    [-9.24, 38.72, 40],
                    [-9.2, 38.75, 120],
                    [-9.24, 38.72, 40],
                  ],
                },
                details: {
                  road_class: [
                    [0, 1, "residential"],
                    [1, 2, "primary"],
                  ],
                  surface: [
                    [0, 1, "asphalt"],
                    [1, 2, "asphalt"],
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }) as typeof fetch,
    });

    const result = await router.routeLoop({
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Quiet",
      bikeStyle: "Road",
      targetDistanceKm: 50,
      seed: "gh-1",
    });

    expect(posted).toMatchObject({
      algorithm: "round_trip",
      profile: "bike",
      "round_trip.distance": 50_000,
      details: ["road_class", "surface"],
    });
    const postedJson = JSON.stringify(posted);
    expect(postedJson).toMatch(/surface == GRAVEL","multiply_by":"0"/);
    expect(postedJson).toMatch(/road_class == PRIMARY/);
    expect(postedJson).not.toMatch(/highway ==/);
    expect(postedJson).not.toMatch(/road_environment == RURAL/);
    expect(postedJson).toMatch(/road_environment == FERRY","multiply_by":"0"/);
    expect(posted).toMatchObject({ elevation: true });
    expect(result.distanceMeters).toBe(49_500);
    expect(result.elevation).toEqual([40, 120, 40]);
    expect(result.climbMeters).toBe(80);
    expect(result.details?.primaryRoadShare).toBeCloseTo(0.5);
  });

  it("scores a recorded GraphHopper generate through the seam", async () => {
    const router = createGraphHopperRouter({
      baseUrl: "http://graphhopper.test",
      fetch: (async (_input, init) => {
        if (!init?.method || init.method === "GET") {
          return new Response(null, { status: 200 });
        }
        return new Response(
          JSON.stringify({
            paths: [
              {
                distance: 30_200,
                time: 4_500_000,
                ascend: 280,
                points: {
                  coordinates: [
                    [-9.24, 38.72, 55],
                    [-9.21, 38.74, 70],
                    [-9.24, 38.72, 55],
                  ],
                },
                details: {
                  road_class: [
                    [0, 1, "residential"],
                    [1, 2, "residential"],
                  ],
                  surface: [
                    [0, 2, "asphalt"],
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }) as typeof fetch,
    });

    await withServer(
      async (baseUrl) => {
        const token = await mintToken();
        const response = await fetch(`${baseUrl}${GENERATE_PATH}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            start: { latitude: 38.72, longitude: -9.24 },
            mood: "Quiet",
            distanceMode: "Short",
            bikeStyle: "Road",
            seed: "recorded-gh",
          }),
        });
        expect(response.status).toBe(200);
        const preview = await response.json();
        expect(preview.regionMode).toBe("inside");
        expect(preview.targetDistanceKm).toBe(30);
        expect(preview.distanceMeters).toBe(30_200);
        expect(preview.geometry.coordinates[0]).toEqual([-9.24, 38.72]);
      },
      { router },
    );
  });

  it("GraphHopper adapter hard-fails when the dependency is down", async () => {
    const router = createGraphHopperRouter({
      baseUrl: "http://graphhopper.test",
      fetch: recordedGraphHopperFetch({ healthOk: false }),
    });
    await expect(router.isUp()).resolves.toBe(false);
    await expect(
      router.routeLoop({
        start: { latitude: 38.72, longitude: -9.24 },
        mood: "Scenic",
        bikeStyle: "Road",
        targetDistanceKm: 50,
        seed: "down",
      }),
    ).rejects.toBeInstanceOf(RouterUnavailableError);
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

describe("scored candidate selection", () => {
  it("picks the better Mood fit among K seeds", async () => {
    const router: LoopRouter = {
      async isUp() {
        return true;
      },
      async routeLoop(request: RouteLoopRequest): Promise<RouteLoopResult> {
        const quietish = !request.seed.includes(":1");
        const coordinates: [number, number][] = [
          [request.start.longitude, request.start.latitude],
          [request.start.longitude + 0.1, request.start.latitude + 0.05],
          [request.start.longitude, request.start.latitude],
        ];
        return {
          geometry: { type: "LineString", coordinates },
          elevation: quietish ? [40, 55, 40] : [40, 120, 40],
          distanceMeters: 50_000,
          climbMeters: quietish ? 300 : 900,
          durationSeconds: 7200,
          details: { primaryRoadShare: quietish ? 0.15 : 0.8 },
        };
      },
    };

    const outcome = await generateLoop(
      router,
      {
        start: { latitude: 38.72, longitude: -9.24 },
        mood: "Quiet",
        distanceMode: "Standard",
        bikeStyle: "Road",
        seed: "pick",
      },
      { candidateCount: 2 },
    );

    expect(outcome.ok).toBe(true);
    if (outcome.ok) {
      expect(outcome.preview.climbMeters).toBe(300);
      expect(outcome.preview.softDegradeReason).toBeUndefined();
    }
  });
});
