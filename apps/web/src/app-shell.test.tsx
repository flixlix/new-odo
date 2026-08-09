import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AppShell } from "./app-shell";
import { AuthProvider } from "./lib/auth";
import { createMemoryAuthSession } from "./lib/auth-session";

afterEach(() => {
  cleanup();
});

describe("@odo-bike/web shell", () => {
  it("exports a bootable AppShell component", () => {
    expect(typeof AppShell).toBe("function");
  });

  it("keeps Generate disabled behind the auth gate when signed out", async () => {
    render(
      <AuthProvider authSession={createMemoryAuthSession()}>
        <AppShell />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(
        (screen.getByRole("button", { name: "Generate" }) as HTMLButtonElement)
          .disabled,
      ).toBe(true);
    });
    expect(screen.getByRole("region", { name: "Sign in to odo" })).toBeTruthy();
  });

  it("opens the authenticated shell when the Rider has a session", async () => {
    render(
      <AuthProvider
        authSession={createMemoryAuthSession({
          session: { accountId: "rider-1", email: "rider@odo.bike" },
          accessToken: "token",
        })}
      >
        <AppShell />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(
        (screen.getByRole("button", { name: "Generate" }) as HTMLButtonElement)
          .disabled,
      ).toBe(false);
    });
    expect(screen.getByText(/Signed in/)).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Sign in to odo" })).toBeNull();
  });
});
