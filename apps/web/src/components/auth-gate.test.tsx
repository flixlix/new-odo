import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AuthGate } from "./auth-gate";
import { createMemoryAuthSession } from "../lib/auth-session";

afterEach(() => {
  cleanup();
});

describe("AuthGate", () => {
  it("offers Apple, Google, and email OTP as Account paths", async () => {
    const auth = createMemoryAuthSession({ otpCode: "424242" });
    render(<AuthGate auth={auth} />);

    expect(
      screen.getByRole("button", { name: "Continue with Apple" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Continue with Google" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Email me a code" }),
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "rider@odo.bike" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Email me a code" }));

    await waitFor(() => {
      expect(screen.getByLabelText("6-digit code")).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText("6-digit code"), {
      target: { value: "424242" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify code" }));

    await waitFor(async () => {
      expect(await auth.getSession()).toEqual({
        accountId: "email-account",
        email: "rider@odo.bike",
      });
    });
  });
});
