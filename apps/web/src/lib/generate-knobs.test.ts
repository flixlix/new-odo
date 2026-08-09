import { describe, expect, it } from "vitest";
import { knobsFromPreferences } from "./generate-knobs";

describe("generate knobs from Preferences", () => {
  it("maps Preferences defaults into Generate request knobs", () => {
    expect(knobsFromPreferences()).toEqual({
      mood: "Scenic",
      distanceMode: "Auto",
      bikeStyle: "Road",
    });
    expect(
      knobsFromPreferences({
        defaultMood: "Hills",
        distanceMode: "Long",
        bikeStyle: "Gravel",
      }),
    ).toEqual({
      mood: "Hills",
      distanceMode: "Long",
      bikeStyle: "Gravel",
    });
  });
});
