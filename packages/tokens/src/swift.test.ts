import { describe, expect, it } from "vitest";
import { toSwiftColorExtension } from "./swift.js";

describe("@odo-bike/tokens Swift Color build", () => {
  it("emits floating-point SwiftUI Color channels from Kinetic hex", () => {
    const swift = toSwiftColorExtension();
    expect(swift).toContain("static let paper = Color(red: 0.968627");
    expect(swift).toContain("static let signal = Color(red: 0.847059");
    expect(swift).not.toMatch(/Color\(red: \d+\//);
  });
});
