import { describe, expect, it } from "vitest";
import { defaultPreferences } from "@odo-bike/domain";

describe("Preferences controls", () => {
  it("keeps new-Rider defaults Scenic / Auto / Road", () => {
    expect(defaultPreferences).toEqual({
      defaultMood: "Scenic",
      distanceMode: "Auto",
      bikeStyle: "Road",
    });
  });
});
