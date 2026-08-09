import { describe, expect, it, vi } from "vitest";
import {
  applyExportStatus,
  createGenerateClient,
  GENERATE_PATH,
  geometryObjectPathFor,
  preferencesFromDb,
  routeFromDb,
  routeInsertFromPreview,
  toGpx,
} from "./index.js";
import type { GenerateLoopRequest, HealthResponse, LoopPreview } from "./index.js";


describe("@odo-bike/api", () => {
  it("types a generate request and health response shape", () => {
    const request: GenerateLoopRequest = {
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Scenic",
      distanceMode: "Auto",
      bikeStyle: "Road",
    };
    const health: HealthResponse = {
      status: "ok",
      graphhopper: "up",
    };

    expect(request.mood).toBe("Scenic");
    expect(health.status).toBe("ok");
    expect(GENERATE_PATH).toBe("/v1/generate");
  });

  it("serializes a LineString Preview into GPX with elevation", () => {
    const gpx = toGpx({
      name: "Carnaxide loop",
      start: { latitude: 38.72, longitude: -9.24 },
      geometry: {
        type: "LineString",
        coordinates: [
          [-9.24, 38.72],
          [-9.23, 38.73],
        ],
      },
      elevation: [40, 55],
    });

    expect(gpx).toContain("<name>Carnaxide loop</name>");
    expect(gpx).toContain('<trkpt lat="38.72" lon="-9.24">');
    expect(gpx).toContain("<ele>40.0</ele>");
    expect(gpx).toContain('<trkpt lat="38.73" lon="-9.23">');
  });

  it("posts generate with bearer token and returns Preview", async () => {
    const preview: LoopPreview = {
      distanceMeters: 50000,
      climbMeters: 600,
      durationSeconds: 7200,
      geometry: { type: "LineString", coordinates: [[-9.24, 38.72]] },
      elevation: [40],
      seed: "abc",
      targetDistanceKm: 50,
      regionMode: "inside",
    };

    const fetchMock = vi.fn(async () =>
      Response.json(preview, { status: 200 }),
    );

    const client = createGenerateClient({
      baseUrl: "https://generate.odo.bike",
      getAccessToken: () => "token-1",
      fetch: fetchMock as unknown as typeof fetch,
    });

    const result = await client.generate({
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Scenic",
      distanceMode: "Auto",
      bikeStyle: "Road",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.preview.seed).toBe("abc");
    }
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://generate.odo.bike/v1/generate");
    expect((init as RequestInit).headers).toMatchObject({
      authorization: "Bearer token-1",
    });
  });

  it("returns unauthorized without calling the network when signed out", async () => {
    const fetchMock = vi.fn();
    const client = createGenerateClient({
      baseUrl: "https://generate.odo.bike",
      getAccessToken: () => null,
      fetch: fetchMock as unknown as typeof fetch,
    });

    const result = await client.generate({
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Scenic",
      distanceMode: "Auto",
      bikeStyle: "Road",
    });

    expect(result).toEqual({
      ok: false,
      status: 401,
      error: {
        code: "unauthorized",
        message: "Sign in required to generate a Loop.",
        retryable: false,
      },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps Preferences and Route DB rows and Export status", () => {
    const preferences = preferencesFromDb({
      rider_id: "rider-1",
      default_mood: "Scenic",
      distance_mode: "Auto",
      bike_style: "Road",
      updated_at: "2026-08-09T00:00:00.000Z",
    });
    expect(preferences).toEqual({
      riderId: "rider-1",
      defaultMood: "Scenic",
      distanceMode: "Auto",
      bikeStyle: "Road",
      updatedAt: "2026-08-09T00:00:00.000Z",
    });

    const path = geometryObjectPathFor("rider-1", "route-1");
    expect(path).toBe("rider-1/route-1.json");

    const insert = routeInsertFromPreview(
      "rider-1",
      {
        name: "Evening loop",
        mood: "Scenic",
        bikeStyle: "Road",
        start: { latitude: 38.72, longitude: -9.24 },
        creationKind: "loop",
        distanceMeters: 50000,
        climbMeters: 600,
        durationSeconds: 7200,
        geometry: { type: "LineString", coordinates: [[-9.24, 38.72]] },
        elevation: [40],
      },
      path,
    );
    expect(insert.rider_id).toBe("rider-1");
    expect(insert.geometry_object_path).toBe(path);

    const route = routeFromDb({
      id: "route-1",
      rider_id: "rider-1",
      name: "Evening loop",
      favorite: false,
      creation_kind: "loop",
      mood: "Scenic",
      bike_style: "Road",
      start_latitude: 38.72,
      start_longitude: -9.24,
      distance_meters: 50000,
      climb_meters: 600,
      duration_seconds: 7200,
      geometry_object_path: path,
      last_exported_at: null,
      last_export_kind: null,
      created_at: "2026-08-09T00:00:00.000Z",
      updated_at: "2026-08-09T00:00:00.000Z",
    });
    const exported = applyExportStatus(route, "gpx", "2026-08-09T01:00:00.000Z");
    expect(exported.lastExportKind).toBe("gpx");
    expect(exported.lastExportedAt).toBe("2026-08-09T01:00:00.000Z");
  });
});
