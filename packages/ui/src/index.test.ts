import { describe, expect, it } from "vitest";
import { kineticColors } from "./index.js";

describe("@odo/ui", () => {
  it("re-exports Kinetic tokens for product foundations", () => {
    expect(kineticColors.signal.hex).toBe("#d8f000");
  });
});
