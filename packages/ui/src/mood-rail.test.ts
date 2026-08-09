import { describe, expect, it } from "vitest";
import { moods } from "@odo-bike/domain";

describe("MoodRail catalog", () => {
  it("keeps the v1 Mood order for the generate ritual", () => {
    expect(moods).toEqual(["Scenic", "Quiet", "Hills", "Easy"]);
  });
});
