import { describe, expect, it } from "vitest";
import {
  BikeStyleControl,
  DistanceModeControl,
  PreferencesForm,
} from "./index.js";

describe("Preferences controls", () => {
  it("exports PreferencesForm with Mood, distance, and bike style controls", () => {
    expect(typeof PreferencesForm).toBe("function");
    expect(typeof DistanceModeControl).toBe("function");
    expect(typeof BikeStyleControl).toBe("function");
  });
});
