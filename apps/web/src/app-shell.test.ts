import { describe, expect, it } from "vitest";
import { AppShell } from "./app-shell";

describe("@odo-bike/web shell", () => {
  it("exports a bootable AppShell component", () => {
    expect(typeof AppShell).toBe("function");
  });
});
