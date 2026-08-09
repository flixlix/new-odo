import { describe, expect, it } from "vitest";
import {
  defaultPreferences,
  exportKinds,
  isWithinServiceRegion,
  moods,
  resolveTargetDistanceKm,
  routeCreationKinds,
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

  it("resolves discrete distance bands and mood-biased Auto inside the clamp", () => {
    expect(resolveTargetDistanceKm("Scenic", "Short")).toBe(30);
    expect(resolveTargetDistanceKm("Scenic", "Standard")).toBe(50);
    expect(resolveTargetDistanceKm("Scenic", "Long")).toBe(80);
    expect(resolveTargetDistanceKm("Easy", "Auto")).toBe(35);
    expect(resolveTargetDistanceKm("Hills", "Auto")).toBe(60);
    expect(resolveTargetDistanceKm("Scenic", "Auto")).toBe(50);
    expect(resolveTargetDistanceKm("Quiet", "Auto")).toBe(45);

    for (const mood of moods) {
      const km = resolveTargetDistanceKm(mood, "Auto");
      expect(km).toBeGreaterThanOrEqual(25);
      expect(km).toBeLessThanOrEqual(90);
    }
  });

  it("treats Carnaxide as inside mainland Portugal Service Region", () => {
    expect(
      isWithinServiceRegion({ latitude: 38.72, longitude: -9.24 }),
    ).toBe(true);
    expect(
      isWithinServiceRegion({ latitude: 40.4, longitude: -3.7 }),
    ).toBe(false);
  });

  it("exposes Route creation and Export kind catalogs", () => {
    expect(routeCreationKinds).toEqual(["loop", "custom"]);
    expect(exportKinds).toEqual(["gpx", "garmin_course", "strava_guided"]);
  });
});
