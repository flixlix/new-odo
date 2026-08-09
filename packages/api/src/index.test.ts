import { describe, expect, it } from "vitest";
import {
  GENERATE_PATH,
  type GenerateLoopRequest,
  type HealthResponse,
  syncContractNotes,
} from "./index.js";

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

  it("documents pull-on-focus and last-write-wins sync expectations", () => {
    expect(syncContractNotes.freshness).toMatch(/pull/i);
    expect(syncContractNotes.conflict).toMatch(/last-write-wins/i);
    expect(syncContractNotes.geometry).toMatch(/Storage/i);
    expect(syncContractNotes.migrateOnSignup).toMatch(/migrate/i);
    expect(syncContractNotes.exportGpx).toMatch(/persist/i);
  });
});
