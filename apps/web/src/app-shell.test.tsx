import { createMemoryRiderSyncStore } from "@odo-bike/api";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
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

  it("saves Preview as Route and manages library favorite, filter, rename, delete", async () => {
    const syncStore = createMemoryRiderSyncStore({ riderId: "rider-1" });
    const focusListeners = new Set<EventListener>();
    const originalAdd = window.addEventListener.bind(window);
    const originalRemove = window.removeEventListener.bind(window);
    vi.spyOn(window, "addEventListener").mockImplementation((type, listener, options) => {
      if (type === "focus" && typeof listener === "function") {
        focusListeners.add(listener as EventListener);
      }
      return originalAdd(type, listener as EventListener, options);
    });
    vi.spyOn(window, "removeEventListener").mockImplementation((type, listener, options) => {
      if (type === "focus" && typeof listener === "function") {
        focusListeners.delete(listener as EventListener);
      }
      return originalRemove(type, listener as EventListener, options);
    });

    render(
      <AuthProvider
        accountAuth={createMemoryAuthSession({
          session: { accountId: "rider-1", email: "rider@odo.bike" },
          accessToken: "token",
        })}
      >
        <AppShell syncStore={syncStore} />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(
        (screen.getByRole("button", { name: "Generate" }) as HTMLButtonElement)
          .disabled,
      ).toBe(false);
    });

    const generateSection = screen.getByLabelText("Generate ritual");
    fireEvent.click(
      within(generateSection).getByRole("radio", { name: "Quiet" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Generate" }));

    await waitFor(() => {
      expect(screen.getByLabelText("Save Preview as Route")).toBeTruthy();
    });

    const saveSection = screen.getByLabelText("Save Preview as Route");
    const nameInput = within(saveSection).getByLabelText("Route name");
    fireEvent.change(nameInput, { target: { value: "Lisbon Quiet" } });
    fireEvent.click(within(saveSection).getByRole("button", { name: "Save Route" }));

    const library = await screen.findByLabelText("Route library");
    await waitFor(() => {
      expect(within(library).getByText("Lisbon Quiet")).toBeTruthy();
    });

    fireEvent.click(within(library).getByRole("button", { name: "Favorite" }));
    await waitFor(() => {
      expect(within(library).getByRole("button", { name: "Favorited" })).toBeTruthy();
    });

    fireEvent.click(within(library).getByLabelText("Favorites"));
    expect(within(library).getByText("Lisbon Quiet")).toBeTruthy();

    fireEvent.change(within(library).getByLabelText("Filter by Mood"), {
      target: { value: "Scenic" },
    });
    expect(within(library).queryByText("Lisbon Quiet")).toBeNull();
    fireEvent.change(within(library).getByLabelText("Filter by Mood"), {
      target: { value: "Quiet" },
    });
    expect(within(library).getByText("Lisbon Quiet")).toBeTruthy();

    fireEvent.click(within(library).getByRole("button", { name: "Rename" }));
    fireEvent.change(within(library).getByLabelText("Route name"), {
      target: { value: "Evening Quiet" },
    });
    fireEvent.click(within(library).getByRole("button", { name: "Save name" }));
    await waitFor(() => {
      expect(within(library).getByText("Evening Quiet")).toBeTruthy();
    });

    const listedBeforeFocus = await syncStore.listRoutes();
    expect(listedBeforeFocus).toHaveLength(1);

    fireEvent.click(within(library).getByLabelText("Favorites"));
    fireEvent.change(within(library).getByLabelText("Filter by Mood"), {
      target: { value: "" },
    });

    await syncStore.createRoute({
      name: "Pulled elsewhere",
      creationKind: "loop",
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Hills",
      geometry: {
        type: "LineString",
        coordinates: [
          [-9.24, 38.72],
          [-9.23, 38.73],
          [-9.24, 38.72],
        ],
      },
    });
    for (const listener of focusListeners) {
      listener(new Event("focus"));
    }
    await waitFor(() => {
      expect(within(library).getByText("Pulled elsewhere")).toBeTruthy();
    });

    const eveningRow = within(library).getByText("Evening Quiet").closest("li");
    expect(eveningRow).toBeTruthy();
    fireEvent.click(within(eveningRow as HTMLElement).getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(within(library).queryByText("Evening Quiet")).toBeNull();
      expect(within(library).getByText("Pulled elsewhere")).toBeTruthy();
    });
  });

  it("exports GPX from Preview and library through the same Export sheet", async () => {
    const syncStore = createMemoryRiderSyncStore({ riderId: "rider-1" });
    const createObjectURL = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:odo-gpx");
    const revokeObjectURL = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => undefined);

    render(
      <AuthProvider
        accountAuth={createMemoryAuthSession({
          session: { accountId: "rider-1", email: "rider@odo.bike" },
          accessToken: "token",
        })}
      >
        <AppShell syncStore={syncStore} />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(
        (screen.getByRole("button", { name: "Generate" }) as HTMLButtonElement)
          .disabled,
      ).toBe(false);
    });

    fireEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(screen.getByLabelText("Save Preview as Route")).toBeTruthy();
    });

    const saveSection = screen.getByLabelText("Save Preview as Route");
    fireEvent.change(within(saveSection).getByLabelText("Route name"), {
      target: { value: "Export Scenic" },
    });
    fireEvent.click(within(saveSection).getByRole("button", { name: "Export" }));

    const sheet = await screen.findByRole("dialog", { name: "Export" });
    expect(
      within(sheet).getByText(/no Connection required for GPX/i),
    ).toBeTruthy();
    expect(within(sheet).getByText(/Import to Strava/i)).toBeTruthy();
    expect(within(sheet).queryByText(/Send to Garmin Connect/i)).toBeNull();
    fireEvent.click(within(sheet).getByRole("button", { name: "Download GPX" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Export" })).toBeNull();
      expect(screen.getByText(/Exported “Export Scenic” as GPX/)).toBeTruthy();
    });

    const afterPreview = await syncStore.listRoutes();
    expect(afterPreview).toHaveLength(1);
    expect(afterPreview[0]).toMatchObject({
      name: "Export Scenic",
      lastExportKind: "gpx",
    });
    expect(afterPreview[0]?.lastExportedAt).toBeTruthy();
    expect(createObjectURL).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalled();

    const library = screen.getByLabelText("Route library");
    fireEvent.click(within(library).getByRole("button", { name: "Export" }));
    const librarySheet = await screen.findByRole("dialog", { name: "Export" });
    expect(within(librarySheet).getByText(/Export Scenic/)).toBeTruthy();
    expect(
      within(librarySheet).getByText(/no Connection required for GPX/i),
    ).toBeTruthy();
    fireEvent.click(
      within(librarySheet).getByRole("button", { name: "Download GPX" }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Export" })).toBeNull();
    });
    const afterLibrary = await syncStore.listRoutes();
    expect(afterLibrary).toHaveLength(1);
    expect(afterLibrary[0]?.lastExportKind).toBe("gpx");
  });

  it("does not persist a Route when Export is canceled before Download GPX", async () => {
    const syncStore = createMemoryRiderSyncStore({ riderId: "rider-1" });

    render(
      <AuthProvider
        accountAuth={createMemoryAuthSession({
          session: { accountId: "rider-1", email: "rider@odo.bike" },
          accessToken: "token",
        })}
      >
        <AppShell syncStore={syncStore} />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(
        (screen.getByRole("button", { name: "Generate" }) as HTMLButtonElement)
          .disabled,
      ).toBe(false);
    });

    fireEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(screen.getByLabelText("Save Preview as Route")).toBeTruthy();
    });

    fireEvent.click(
      within(screen.getByLabelText("Save Preview as Route")).getByRole(
        "button",
        { name: "Export" },
      ),
    );
    const sheet = await screen.findByRole("dialog", { name: "Export" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Cancel" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Export" })).toBeNull();
    });
    expect(await syncStore.listRoutes()).toEqual([]);
  });

  it("orders Export sheet GPX → Garmin when connected → Strava and manages Garmin Connection", async () => {
    const syncStore = createMemoryRiderSyncStore({ riderId: "rider-1" });
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:odo-gpx");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const open = vi.fn();
    vi.stubGlobal("open", open);

    render(
      <AuthProvider
        accountAuth={createMemoryAuthSession({
          session: { accountId: "rider-1", email: "rider@odo.bike" },
          accessToken: "token",
        })}
      >
        <AppShell syncStore={syncStore} />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(
        (screen.getByRole("button", { name: "Generate" }) as HTMLButtonElement)
          .disabled,
      ).toBe(false);
    });

    fireEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(screen.getByLabelText("Save Preview as Route")).toBeTruthy();
    });

    const connections = screen.getByLabelText("Connections");
    fireEvent.click(
      within(connections).getByRole("button", { name: "Connect Garmin" }),
    );
    await waitFor(() => {
      expect(
        within(connections).getByRole("button", { name: "Disconnect Garmin" }),
      ).toBeTruthy();
    });

    fireEvent.click(
      within(screen.getByLabelText("Save Preview as Route")).getByRole(
        "button",
        { name: "Export" },
      ),
    );

    const sheet = await screen.findByRole("dialog", { name: "Export" });
    const options = within(sheet).getByLabelText("Export options");
    const items = within(options).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]?.textContent).toMatch(/Download GPX/);
    expect(items[1]?.textContent).toMatch(/Send to Garmin Connect/);
    expect(items[2]?.textContent).toMatch(/Import to Strava/);
    expect(items[2]?.textContent?.toLowerCase()).not.toMatch(
      /oauth|activity upload|api route/,
    );
    expect(
      within(items[1] as HTMLElement).getByRole("button", {
        name: "Unavailable",
      }),
    ).toBeTruthy();

    fireEvent.click(
      within(items[0] as HTMLElement).getByRole("button", {
        name: "Download GPX",
      }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Export" })).toBeNull();
    });
    expect(await syncStore.listRoutes()).toEqual([
      expect.objectContaining({ lastExportKind: "gpx" }),
    ]);

    const library = screen.getByLabelText("Route library");
    fireEvent.click(within(library).getByRole("button", { name: "Export" }));
    const librarySheet = await screen.findByRole("dialog", { name: "Export" });
    const libraryItems = within(
      within(librarySheet).getByLabelText("Export options"),
    ).getAllByRole("listitem");
    fireEvent.click(
      within(libraryItems[2] as HTMLElement).getByRole("button", {
        name: "Continue",
      }),
    );
    await waitFor(() => {
      expect(open).toHaveBeenCalledWith(
        expect.stringContaining("strava.com"),
        "_blank",
        "noopener,noreferrer",
      );
    });
    await waitFor(async () => {
      expect(await syncStore.listRoutes()).toEqual([
        expect.objectContaining({ lastExportKind: "strava_guided" }),
      ]);
    });

    fireEvent.click(
      within(connections).getByRole("button", { name: "Disconnect Garmin" }),
    );
    await waitFor(() => {
      expect(
        within(connections).getByRole("button", { name: "Connect Garmin" }),
      ).toBeTruthy();
    });
    expect(await syncStore.listConnections()).toEqual([]);
  });
});
