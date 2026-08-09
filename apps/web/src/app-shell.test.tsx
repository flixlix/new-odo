import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "./app-shell";
import { AuthProvider } from "./lib/auth";
import { createMemoryAuthSession } from "./lib/auth-session";

vi.mock("maplibre-gl", () => {
  class MapMock {
    constructor() {}
    addControl() {
      return this;
    }
    on() {
      return this;
    }
    once() {
      return this;
    }
    addSource() {
      return this;
    }
    addLayer() {
      return this;
    }
    getSource() {
      return { setData() {} };
    }
    isStyleLoaded() {
      return true;
    }
    flyTo() {}
    fitBounds() {}
    remove() {}
  }

  return {
    Map: MapMock,
    NavigationControl: class {},
    LngLatBounds: class {
      extend() {
        return this;
      }
    },
  };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        distanceMeters: 50_000,
        climbMeters: 550,
        durationSeconds: 8_182,
        geometry: {
          type: "LineString",
          coordinates: [
            [-9.24, 38.72],
            [-9.23, 38.73],
            [-9.24, 38.72],
          ],
        },
        elevation: [40, 52, 40],
      }),
    ),
  );
});

describe("@odo-bike/web shell", () => {
  it("exports a bootable AppShell component", () => {
    expect(typeof AppShell).toBe("function");
  });

  it("keeps Generate disabled behind the auth gate when signed out", async () => {
    render(
      <AuthProvider accountAuth={createMemoryAuthSession()}>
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

  it("runs Mood → Generate → Preview with path stats when signed in", async () => {
    render(
      <AuthProvider
        accountAuth={createMemoryAuthSession({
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

    expect(screen.getByRole("radiogroup", { name: "Mood" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Scenic" })).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Hills" }));
    fireEvent.click(screen.getByRole("button", { name: "Generate" }));

    await waitFor(() => {
      expect(screen.getByLabelText("Preview map")).toBeTruthy();
      expect(screen.getByText("50.0 km")).toBeTruthy();
      expect(screen.getByText("550 m")).toBeTruthy();
      expect(screen.getByText(/2h 16m|136m/)).toBeTruthy();
    });

    expect(screen.getByRole("region", { name: "About map data" })).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(screen.getByLabelText("Preview map")).toBeTruthy();
      expect(screen.getByText("50.0 km")).toBeTruthy();
    });
  });
});
