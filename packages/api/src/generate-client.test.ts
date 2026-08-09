import { describe, expect, it, vi } from "vitest";
import { GENERATE_PATH } from "./generate.js";
import { createGenerateClient } from "./generate-client.js";

const request = {
  start: { latitude: 38.72, longitude: -9.24 },
  mood: "Scenic" as const,
  distanceMode: "Auto" as const,
  bikeStyle: "Road" as const,
};

const preview = {
  distanceMeters: 50_000,
  climbMeters: 550,
  durationSeconds: 8_182,
  geometry: {
    type: "LineString" as const,
    coordinates: [
      [-9.24, 38.72],
      [-9.23, 38.73],
      [-9.24, 38.72],
    ],
  },
  elevation: [40, 52, 40],
  seed: "test-seed",
  targetDistanceKm: 50,
  regionMode: "inside" as const,
};

describe("createGenerateClient", () => {
  it("returns unauthorized when no access token is available", async () => {
    const fetchImpl = vi.fn();
    const client = createGenerateClient({
      baseUrl: "http://generate.test",
      getAccessToken: () => null,
      fetch: fetchImpl,
    });

    await expect(client.generate(request)).resolves.toEqual({
      ok: false,
      status: 401,
      error: {
        code: "unauthorized",
        message: "Sign in required to generate a Loop.",
        retryable: false,
      },
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("posts the generate request with Bearer auth and returns a Preview", async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json(preview, { status: 200 }),
    );
    const client = createGenerateClient({
      baseUrl: "http://generate.test",
      getAccessToken: () => "rider-token",
      fetch: fetchImpl,
    });

    await expect(client.generate(request)).resolves.toEqual({
      ok: true,
      preview,
    });
    expect(fetchImpl).toHaveBeenCalledWith(
      `http://generate.test${GENERATE_PATH}`,
      expect.objectContaining({
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer rider-token",
        },
        body: JSON.stringify(request),
      }),
    );
  });
});
