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

function renderSignedIn(options?: {
  syncStore?: ReturnType<typeof createMemoryRiderSyncStore>;
  preferencesStore?: ReturnType<typeof createMemoryPreferencesStore>;
}) {
  return render(
    <AuthProvider
      accountAuth={createMemoryAuthSession({
        session: { accountId: "rider-1", email: "rider@odo.bike" },
        accessToken: "token",
      })}
    >
      <AppShell
        syncStore={options?.syncStore}
        preferencesStore={
          options?.preferencesStore ?? createMemoryPreferencesStore("rider-1")
        }
      />
    </AuthProvider>,
  );
}

async function waitForGenerateReady() {
  await waitFor(() => {
    expect(
      (screen.getByRole("button", { name: "Generate" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });
}

async function openPreferences() {
  fireEvent.click(screen.getByRole("button", { name: "Preferences" }));
  return screen.findByRole("dialog", { name: "Preferences" });
}

async function openSecondary(name: "Library" | "Connections" | "Account") {
  fireEvent.click(screen.getByRole("button", { name: name }));
  return screen.findByLabelText(`${name} surface`);
}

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

  it("composes control deck chrome: ritual rail, preview plane, and shell ghosts", async () => {
    renderSignedIn();
    await waitForGenerateReady();

    expect(screen.getByLabelText("Ritual rail")).toBeTruthy();
    expect(screen.getByLabelText("Preview plane")).toBeTruthy();
    expect(screen.getByLabelText("Generate ritual")).toBeTruthy();
    const chrome = screen.getByLabelText("Shell chrome");
    expect(within(chrome).getByRole("button", { name: "Preferences" })).toBeTruthy();
    expect(within(chrome).getByRole("button", { name: "Library" })).toBeTruthy();
    expect(within(chrome).getByRole("button", { name: "Connections" })).toBeTruthy();
    expect(within(chrome).getByRole("button", { name: "Account" })).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Sign out" }),
    ).toBeNull();
    expect(
      screen.getByText("Generate a loop back to Start"),
    ).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Preferences" })).toBeNull();
  });

  it("opens Preferences as a modal from the rail ghost and blocks Generate while open", async () => {
    renderSignedIn();
    await waitForGenerateReady();

    const dialog = await openPreferences();
    expect(within(dialog).getByRole("button", { name: "Save Preferences" })).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Generate" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Preferences" })).toBeNull();
    });
    expect(
      (screen.getByRole("button", { name: "Generate" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });

  it("replaces the Preview plane with one secondary at a time and returns via Back", async () => {
    renderSignedIn({
      syncStore: createMemoryRiderSyncStore({ riderId: "rider-1" }),
    });
    await waitForGenerateReady();

    expect(screen.getByLabelText("Preview map")).toBeTruthy();
    await openSecondary("Library");
    expect(screen.getByLabelText("Route library")).toBeTruthy();
    expect(screen.queryByLabelText("Preview map")).toBeNull();
    expect(screen.queryByLabelText("Connections")).toBeNull();

    const generate = screen.getByLabelText("Generate ritual");
    expect(generate.hasAttribute("inert")).toBe(true);
    expect(
      (screen.getByRole("button", { name: "Generate" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    await openSecondary("Connections");
    expect(screen.getByLabelText("Connections")).toBeTruthy();
    expect(screen.queryByLabelText("Route library")).toBeNull();

    fireEvent.click(
      screen.getByRole("button", { name: "Back to Generate" }),
    );
    await waitFor(() => {
      expect(screen.getByLabelText("Preview map")).toBeTruthy();
      expect(screen.queryByLabelText("Connections")).toBeNull();
    });
    expect(
      (screen.getByRole("button", { name: "Generate" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });

  it("puts Sign out on the Account surface", async () => {
    const accountAuth = createMemoryAuthSession({
      session: { accountId: "rider-1", email: "rider@odo.bike" },
      accessToken: "token",
    });
    const signOut = vi.spyOn(accountAuth, "signOut");
    render(
      <AuthProvider accountAuth={accountAuth}>
        <AppShell preferencesStore={createMemoryPreferencesStore("rider-1")} />
      </AuthProvider>,
    );
    await waitForGenerateReady();

    await openSecondary("Account");
    expect(screen.getByText(/rider@odo.bike/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => {
      expect(signOut).toHaveBeenCalled();
    });
  });

  it("runs Mood → Generate → Preview with path stats when signed in", async () => {
    renderSignedIn();
    await waitForGenerateReady();

    const generateSection = screen.getByLabelText("Generate ritual");
    expect(
      within(generateSection).getByRole("radiogroup", { name: "Mood" }),
    ).toBeTruthy();
    fireEvent.click(within(generateSection).getByRole("radio", { name: "Hills" }));
    fireEvent.click(screen.getByRole("button", { name: "Generate" }));

    await waitFor(() => {
      expect(screen.getByLabelText("Preview map")).toBeTruthy();
      expect(screen.getByText("60.0 km")).toBeTruthy();
      expect(screen.getByText("550 m")).toBeTruthy();
      expect(screen.getByText(/2h 16m|136m/)).toBeTruthy();
    });

    expect(screen.getByRole("region", { name: "About map data" })).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Generate a loop back to Start")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(screen.getByLabelText("Preview map")).toBeTruthy();
      expect(screen.getByText("60.0 km")).toBeTruthy();
    });
  });

  it("lets Preferences drive Generate and keeps Preview overrides local", async () => {
    const preferencesStore = createMemoryPreferencesStore("rider-1");
    renderSignedIn({ preferencesStore });
    await waitForGenerateReady();

    const preferences = await openPreferences();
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
    fireEvent.click(
      within(preferences).getByRole("button", { name: "Save Preferences" }),
    );

    await waitFor(async () => {
      await expect(preferencesStore.getPreferences()).resolves.toMatchObject({
        defaultMood: "Quiet",
        distanceMode: "Short",
        bikeStyle: "Gravel",
      });
      expect(screen.queryByRole("dialog", { name: "Preferences" })).toBeNull();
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

  it("discards Preferences dialog edits on Cancel without reseeding ritual", async () => {
    const preferencesStore = createMemoryPreferencesStore("rider-1");
    renderSignedIn({ preferencesStore });
    await waitForGenerateReady();

    const generateSection = screen.getByLabelText("Generate ritual");
    const scenicBefore = within(generateSection).getByRole("radio", {
      name: "Scenic",
    });
    expect(scenicBefore.getAttribute("aria-checked")).toBe("true");

    const preferences = await openPreferences();
    fireEvent.click(
      Array.from(preferences.querySelectorAll('[role="radio"]')).find(
        (el) => el.textContent === "Hills",
      )!,
    );
    fireEvent.click(within(preferences).getByRole("button", { name: "Cancel" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Preferences" })).toBeNull();
    });
    await expect(preferencesStore.getPreferences()).resolves.toMatchObject({
      defaultMood: "Scenic",
    });
    expect(
      within(generateSection)
        .getByRole("radio", { name: "Scenic" })
        .getAttribute("aria-checked"),
    ).toBe("true");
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

    renderSignedIn({ syncStore });
    await waitForGenerateReady();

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

    await openSecondary("Library");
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

    renderSignedIn({ syncStore });
    await waitForGenerateReady();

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

    await openSecondary("Library");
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
    renderSignedIn({ syncStore });
    await waitForGenerateReady();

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

    renderSignedIn({ syncStore });
    await waitForGenerateReady();

    fireEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(screen.getByLabelText("Save Preview as Route")).toBeTruthy();
    });

    await openSecondary("Connections");
    const connections = screen.getByLabelText("Connections");
    fireEvent.click(
      within(connections).getByRole("button", { name: "Connect Garmin" }),
    );
    await waitFor(() => {
      expect(
        within(connections).getByRole("button", { name: "Disconnect Garmin" }),
      ).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Back to Generate" }));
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

    await openSecondary("Library");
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

    fireEvent.click(screen.getByRole("button", { name: "Connections" }));
    const connectionsAgain = await screen.findByLabelText("Connections");
    fireEvent.click(
      within(connectionsAgain).getByRole("button", {
        name: "Disconnect Garmin",
      }),
    );
    await waitFor(() => {
      expect(
        within(connectionsAgain).getByRole("button", {
          name: "Connect Garmin",
        }),
      ).toBeTruthy();
    });
    expect(await syncStore.listConnections()).toEqual([]);
  });
});
