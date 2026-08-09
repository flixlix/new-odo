import { describe, expect, it } from "vitest";
import { AppShell } from "./app-shell";

describe("AppShell", () => {
  it("exports the product shell component", () => {
    expect(typeof AppShell).toBe("function");
  });
});
