import { describe, expect, it } from "vitest";
import { createMemoryAuthSession } from "./auth-session";

describe("memory WebAuthSession", () => {
  it("signs in with Apple or Google without merging credential paths", async () => {
    const apple = createMemoryAuthSession();
    const google = createMemoryAuthSession();

    await apple.signInWithOAuth("apple");
    await google.signInWithOAuth("google");

    expect(await apple.getSession()).toEqual({
      accountId: "apple-account",
      email: "apple@odo.bike",
    });
    expect(await google.getSession()).toEqual({
      accountId: "google-account",
      email: "google@odo.bike",
    });
    expect(await apple.getAccessToken()).toBe("apple-token");
    expect(await google.getAccessToken()).toBe("google-token");
  });

  it("completes email OTP with an explicit verify step", async () => {
    const auth = createMemoryAuthSession({ otpCode: "654321" });
    const events: Array<string | null> = [];
    auth.onChange((session) => {
      events.push(session?.accountId ?? null);
    });

    expect(await auth.sendEmailOtp("rider@odo.bike")).toEqual({ error: null });
    expect(await auth.getSession()).toBeNull();

    expect(await auth.verifyEmailOtp("rider@odo.bike", "000000")).toEqual({
      error: "That code is incorrect.",
    });
    expect(await auth.verifyEmailOtp("rider@odo.bike", "654321")).toEqual({
      error: null,
    });
    expect(await auth.getSession()).toEqual({
      accountId: "email-account",
      email: "rider@odo.bike",
    });
    expect(events).toEqual(["email-account"]);
  });

  it("clears the Account session on sign out", async () => {
    const auth = createMemoryAuthSession({
      session: { accountId: "rider-1", email: "rider@odo.bike" },
      accessToken: "token",
    });

    await auth.signOut();

    expect(await auth.getSession()).toBeNull();
    expect(await auth.getAccessToken()).toBeNull();
  });
});
