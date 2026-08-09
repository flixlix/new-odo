import { describe, expect, it } from "vitest";
import {
  defaultPreferences,
  moods,
  riderFromAccount,
  type Connection,
  type Route,
} from "./index.js";

describe("@odo-bike/domain", () => {
  it("exposes v1 Mood catalog and default Preferences", () => {
    expect(moods).toEqual(["Scenic", "Quiet", "Hills", "Easy"]);
    expect(defaultPreferences).toEqual({
      defaultMood: "Scenic",
      distanceMode: "Auto",
      bikeStyle: "Road",
    });
  });

  it("types synced Route and Connection shapes", () => {
    const route: Route = {
      id: "11111111-1111-1111-1111-111111111111",
      riderId: "22222222-2222-2222-2222-222222222222",
      name: "Morning loop",
      favorite: true,
      creationKind: "loop",
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Scenic",
      lastExportedAt: null,
      lastExportKind: null,
      createdAt: "2026-08-09T12:00:00.000Z",
      updatedAt: "2026-08-09T12:00:00.000Z",
    };
    const connection: Connection = {
      id: "33333333-3333-3333-3333-333333333333",
      riderId: route.riderId,
      provider: "garmin",
      status: "connected",
      updatedAt: "2026-08-09T12:00:00.000Z",
    };

    expect(route.creationKind).toBe("loop");
    expect(connection.provider).toBe("garmin");
    expect(riderFromAccount(route.riderId)).toEqual({
      id: route.riderId,
      accountId: route.riderId,
    });
  });
});
