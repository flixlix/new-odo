import { describe, expect, it } from "vitest";
import { defaultPreferences, moods } from "./index.js";

describe("@odo-bike/domain", () => {
  it("exposes v1 Mood catalog and default Preferences", () => {
    expect(moods).toEqual(["Scenic", "Quiet", "Hills", "Easy"]);
    expect(defaultPreferences).toEqual({
      defaultMood: "Scenic",
      distanceMode: "Auto",
      bikeStyle: "Road",
    });
  });
});
