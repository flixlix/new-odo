import { describe, expect, it } from "vitest";
import { getHealth } from "./index.js";

describe("@odo-bike/generation-service shell", () => {
  it("reports health with GraphHopper dependency status", () => {
    expect(getHealth()).toEqual({
      status: "ok",
      graphhopper: "down",
    });
  });
});
