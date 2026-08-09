import { describe, expect, it } from "vitest";
import { climbMetersFromElevation } from "./climb-meters.js";

describe("climbMetersFromElevation", () => {
  it("returns 0 for short profiles", () => {
    expect(climbMetersFromElevation([])).toBe(0);
    expect(climbMetersFromElevation([40])).toBe(0);
  });

  it("counts sustained climb and ignores DEM chatter below the threshold", () => {
    expect(climbMetersFromElevation([40, 120, 40])).toBe(80);
    expect(
      climbMetersFromElevation([
        100, 101, 102, 101, 102, 101, 150, 151, 149, 150,
      ]),
    ).toBe(50);
  });

  it("matches Strava-style hysteresis on a noisy out-and-back", () => {
    const noisy = Array.from({ length: 40 }, (_, index) => {
      const trend = index < 20 ? index * 4 : (39 - index) * 4;
      return 50 + trend + (index % 2 === 0 ? 3 : -3);
    });
    const raw = noisy.reduce((sum, value, index, all) => {
      if (index === 0) return 0;
      const delta = value - all[index - 1]!;
      return delta > 0 ? sum + delta : sum;
    }, 0);
    const smoothed = climbMetersFromElevation(noisy);
    expect(raw).toBeGreaterThan(smoothed);
    expect(smoothed).toBeGreaterThan(50);
    expect(smoothed).toBeLessThan(100);
  });
});
