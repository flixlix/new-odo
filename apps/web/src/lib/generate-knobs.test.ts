import { describe, expect, it } from "vitest";
import { defaultPreferences } from "@odo-bike/domain";
import { knobsFromPreferences, mergeGenerateKnobs } from "./generate-knobs";

describe("generate knobs from Preferences", () => {
  it("uses Preferences unless Preview overrides are provided", () => {
    expect(knobsFromPreferences()).toEqual({
      mood: "Scenic",
      distanceMode: "Auto",
      bikeStyle: "Road",
    });

    const saved = {
      ...defaultPreferences,
      defaultMood: "Hills" as const,
      distanceMode: "Long" as const,
      bikeStyle: "Gravel" as const,
    };
    expect(mergeGenerateKnobs(saved)).toEqual({
      mood: "Hills",
      distanceMode: "Long",
      bikeStyle: "Gravel",
    });
    expect(
      mergeGenerateKnobs(saved, {
        mood: "Easy",
        distanceMode: "Short",
      }),
    ).toEqual({
      mood: "Easy",
      distanceMode: "Short",
      bikeStyle: "Gravel",
    });
  });
});
