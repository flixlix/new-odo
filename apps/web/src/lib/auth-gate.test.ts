import { describe, expect, it } from "vitest";
import { canStartGenerate, shouldShowAuthGate } from "./auth-gate";

describe("web generate auth gate", () => {
  it("blocks generate when auth is required and the Rider is signed out", () => {
    expect(
      canStartGenerate({
        authRequired: true,
        session: null,
      }),
    ).toBe(false);
  });

  it("allows generate when the Rider has an Account session", () => {
    expect(
      canStartGenerate({
        authRequired: true,
        session: { accountId: "rider-1", email: "rider@odo.bike" },
      }),
    ).toBe(true);
  });

  it("allows generate when auth is not configured for local dogfood", () => {
    expect(
      canStartGenerate({
        authRequired: false,
        session: null,
      }),
    ).toBe(true);
  });

  it("shows the auth gate only for signed-out visitors when auth is required", () => {
    expect(
      shouldShowAuthGate({
        authRequired: true,
        session: null,
      }),
    ).toBe(true);
    expect(
      shouldShowAuthGate({
        authRequired: true,
        session: { accountId: "rider-1", email: null },
      }),
    ).toBe(false);
    expect(
      shouldShowAuthGate({
        authRequired: false,
        session: null,
      }),
    ).toBe(false);
  });
});
