import { describe, expect, it } from "vitest";
import {
  exportSheetActions,
  GARMIN_COURSES_PUBLISH_ENABLED,
  publishGarminCourse,
  STRAVA_ROUTEBUILDER_GUIDE_URL,
} from "./export-sheet.js";

describe("exportSheetActions", () => {
  it("orders GPX, then Garmin when connected, then Strava guide", () => {
    expect(
      exportSheetActions({ garminConnectionStatus: null }).map(
        (action) => action.id,
      ),
    ).toEqual(["gpx", "strava_guided"]);

    expect(
      exportSheetActions({ garminConnectionStatus: "connected" }).map(
        (action) => action.id,
      ),
    ).toEqual(["gpx", "garmin_course", "strava_guided"]);
  });

  it("keeps Garmin Courses inactive while partner publish is paused", async () => {
    expect(GARMIN_COURSES_PUBLISH_ENABLED).toBe(false);
    const garmin = exportSheetActions({
      garminConnectionStatus: "connected",
    }).find((action) => action.id === "garmin_course");
    expect(garmin).toMatchObject({ enabled: false, kind: "garmin_course" });

    await expect(
      publishGarminCourse({
        connectionStatus: "connected",
        routeName: "Quiet loop",
      }),
    ).resolves.toEqual({ ok: false, reason: "inactive" });
  });

  it("describes Strava as guided GPX without promising API Route save", () => {
    const strava = exportSheetActions({
      garminConnectionStatus: "disconnected",
    }).find((action) => action.id === "strava_guided");
    expect(strava).toMatchObject({
      enabled: true,
      href: STRAVA_ROUTEBUILDER_GUIDE_URL,
    });
    expect(strava?.description.toLowerCase()).not.toMatch(
      /oauth|activity upload|api route/,
    );
  });
});
