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
import { createMemoryPreferencesStore } from "./lib/preferences-store";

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
    vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      const targetDistanceKm =
        body.distanceMode === "Short"
          ? 30
          : body.distanceMode === "Long"
            ? 80
            : body.distanceMode === "Auto" && body.mood === "Easy"
              ? 35
              : body.distanceMode === "Auto" && body.mood === "Hills"
                ? 60
                : 50;
      return Response.json({
        distanceMeters: targetDistanceKm * 1000,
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
        softDegradeReason:
          body.mood === "Quiet" && body.bikeStyle === "Gravel"
            ? "Limited Quiet gravel network near Start — mixed in quieter paved connectors."
            : undefined,
        seed: body.seed ?? "test-seed",
        targetDistanceKm,
        regionMode: "inside",
      });
    }),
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
    const preferencesStore = createMemoryPreferencesStore("rider-1");
    render(
      <AuthProvider
        accountAuth={createMemoryAuthSession({
          session: { accountId: "rider-1", email: "rider@odo.bike" },
          accessToken: "token",
        })}
      >
        <AppShell preferencesStore={preferencesStore} />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(
        (screen.getByRole("button", { name: "Generate" }) as HTMLButtonElement)
          .disabled,
      ).toBe(false);
    });

    expect(screen.getAllByRole("radiogroup", { name: "Mood" }).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole("radio", { name: "Hills" })[1]!);
    fireEvent.click(screen.getByRole("button", { name: "Generate" }));

    await waitFor(() => {
      expect(screen.getByLabelText("Preview map")).toBeTruthy();
      expect(screen.getByText("60.0 km")).toBeTruthy();
      expect(screen.getByText("550 m")).toBeTruthy();
      expect(screen.getByText(/2h 16m|136m/)).toBeTruthy();
    });

    expect(screen.getByRole("region", { name: "About map data" })).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(screen.getByLabelText("Preview map")).toBeTruthy();
      expect(screen.getByText("60.0 km")).toBeTruthy();
    });
  });

  it("lets Preferences drive Generate and keeps Preview overrides local", async () => {
    const preferencesStore = createMemoryPreferencesStore("rider-1");
    render(
      <AuthProvider
        accountAuth={createMemoryAuthSession({
          session: { accountId: "rider-1", email: "rider@odo.bike" },
          accessToken: "token",
        })}
      >
        <AppShell preferencesStore={preferencesStore} />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Save Preferences" }),
      ).toBeTruthy();
    });

    const preferences = screen.getByLabelText("Preferences");
    fireEvent.click(
      Array.from(preferences.querySelectorAll('[role="radio"]')).find(
        (el) => el.textContent === "Quiet",
      )!,
    );
    fireEvent.click(
      Array.from(preferences.querySelectorAll('[role="radio"]')).find(
        (el) => el.textContent === "Short",
      )!,
    );
    fireEvent.click(
      Array.from(preferences.querySelectorAll('[role="radio"]')).find(
        (el) => el.textContent === "Gravel",
      )!,
    );
    fireEvent.click(screen.getByRole("button", { name: "Save Preferences" }));

    await waitFor(async () => {
      await expect(preferencesStore.getPreferences()).resolves.toMatchObject({
        defaultMood: "Quiet",
        distanceMode: "Short",
        bikeStyle: "Gravel",
      });
    });

    fireEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(screen.getByText(/Quiet gravel/i)).toBeTruthy();
      expect(screen.getByText("30.0 km")).toBeTruthy();
    });

    const generateSection = screen.getByLabelText("Generate ritual");
    fireEvent.click(
      Array.from(generateSection.querySelectorAll('[role="radio"]')).find(
        (el) => el.textContent === "Easy",
      )!,
    );
    fireEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      const calls = vi.mocked(fetch).mock.calls;
      const lastBody = JSON.parse(String(calls.at(-1)?.[1]?.body));
      expect(lastBody).toMatchObject({
        mood: "Easy",
        distanceMode: "Short",
        bikeStyle: "Gravel",
      });
    });
  });
});
