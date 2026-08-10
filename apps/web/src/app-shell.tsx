import {
  createGenerateClient,
  createMemoryRiderSyncStore,
  exportRouteWithKind,
  STRAVA_ROUTEBUILDER_GUIDE_URL,
  type LoopPreview,
  type RiderSyncStore,
  type SyncedRoute,
} from "@odo-bike/api";
import {
  defaultPreferences,
  type BikeStyle,
  type Connection,
  type DistanceMode,
  type ExportKind,
  type Mood,
  type Preferences,
  type Start,
} from "@odo-bike/domain";
import {
  BikeStyleControl,
  Button,
  DistanceModeControl,
  MoodRail,
} from "@odo-bike/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { AccountPanel } from "./components/account-panel";
import { AuthGate } from "./components/auth-gate";
import { ConnectionSettings } from "./components/connection-settings";
import { ExportSheet } from "./components/export-sheet";
import { MapAbout } from "./components/map-about";
import { PreferencesDialog } from "./components/preferences-dialog";
import { PreviewMap } from "./components/preview-map";
import { RouteLibrary } from "./components/route-library";
import { SecondarySurface } from "./components/secondary-surface";
import { useAuth } from "./lib/auth";
import { canStartGenerate, shouldShowAuthGate } from "./lib/auth-gate";
import { getWebConfig } from "./lib/config";
import { downloadTextFile } from "./lib/download-text-file";
import { knobsFromPreferences } from "./lib/generate-knobs";
import {
  createMemoryPreferencesStore,
  createSupabasePreferencesStore,
  type PreferencesStore,
} from "./lib/preferences-store";
import { createConfiguredSupabaseClient } from "./lib/supabase-auth";
import { createSupabaseRiderSyncStore } from "./lib/supabase-rider-sync-store";

type ExportSession =
  | {
      origin: "preview";
      name: string;
      mood: Mood;
      start: Start;
      geometry: LoopPreview["geometry"];
      elevation: number[];
    }
  | {
      origin: "library";
      route: SyncedRoute;
      name: string;
    };

type SecondarySurfaceId = "library" | "connections" | "account";

const DOGFOOD_START: Start = { latitude: 38.72, longitude: -9.24 };

type LocalPreview = {
  preview: LoopPreview;
  mood: Mood;
  start: Start;
};

function formatKm(meters: number) {
  return `${(meters / 1000).toFixed(1)} km`;
}

function formatClimb(meters: number) {
  return `${Math.round(meters)} m`;
}

function formatDuration(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
}

function defaultRouteName(mood: Mood) {
  return `${mood} loop`;
}

export type AppShellProps = {
  syncStore?: RiderSyncStore | null;
  preferencesStore?: PreferencesStore;
};

export function AppShell({
  syncStore: injectedStore,
  preferencesStore,
}: AppShellProps = {}) {
  const auth = useAuth();
  const config = getWebConfig();
  const session = auth.session;
  const showGate = shouldShowAuthGate({
    authRequired: auth.configured,
    session,
  });
  const canGenerate = canStartGenerate({
    authRequired: auth.configured,
    session,
  });

  const supabaseClient = useMemo(
    () =>
      createConfiguredSupabaseClient({
        supabaseUrl: config.supabaseUrl,
        supabaseAnonKey: config.supabaseAnonKey,
      }),
    [config.supabaseUrl, config.supabaseAnonKey],
  );

  const supabaseStore = useMemo(
    () =>
      supabaseClient ? createSupabaseRiderSyncStore(supabaseClient) : null,
    [supabaseClient],
  );

  const localStore = useMemo(
    () =>
      createMemoryRiderSyncStore({
        riderId: auth.rider?.id ?? "local-dogfood",
      }),
    [auth.rider?.id],
  );

  const syncMode = supabaseStore ? "supabase" : "local";

  const syncStore =
    injectedStore !== undefined
      ? injectedStore
      : (supabaseStore ?? localStore);

  const canUseLibrary = Boolean(syncStore) && !showGate && !auth.loading;

  const initialKnobs = knobsFromPreferences(defaultPreferences);
  const [preferences, setPreferences] =
    useState<Preferences>(defaultPreferences);
  const [mood, setMood] = useState<Mood>(initialKnobs.mood);
  const [distanceMode, setDistanceMode] = useState<DistanceMode>(
    initialKnobs.distanceMode,
  );
  const [bikeStyle, setBikeStyle] = useState<BikeStyle>(
    initialKnobs.bikeStyle,
  );
  const [localPreview, setLocalPreview] = useState<LocalPreview | null>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [preferencesError, setPreferencesError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [secondarySurface, setSecondarySurface] =
    useState<SecondarySurfaceId | null>(null);
  const [routeName, setRouteName] = useState(
    defaultRouteName(defaultPreferences.defaultMood),
  );
  const [routes, setRoutes] = useState<SyncedRoute[]>([]);
  const [garminConnection, setGarminConnection] = useState<Connection | null>(
    null,
  );
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [libraryBusy, setLibraryBusy] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [exportSession, setExportSession] = useState<ExportSession | null>(
    null,
  );
  const [exportBusy, setExportBusy] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const generateSeededFromPreferences = useRef(false);
  const start = DOGFOOD_START;
  const preview = localPreview?.preview ?? null;
  const ritualInert = secondarySurface !== null;
  const generateBlocked =
    !canGenerate || generating || preferencesOpen || ritualInert;

  const riderId = auth.rider?.id ?? null;
  const store = useMemo(() => {
    if (preferencesStore) {
      return preferencesStore;
    }
    if (riderId && auth.supabase) {
      return createSupabasePreferencesStore(auth.supabase, riderId);
    }
    return createMemoryPreferencesStore(riderId ?? undefined);
  }, [preferencesStore, riderId, auth.supabase]);

  function applyPreferencesToGenerate(next: Preferences) {
    const fromPreferences = knobsFromPreferences(next);
    setMood(fromPreferences.mood);
    setDistanceMode(fromPreferences.distanceMode);
    setBikeStyle(fromPreferences.bikeStyle);
    generateSeededFromPreferences.current = true;
  }

  useEffect(() => {
    let cancelled = false;
    generateSeededFromPreferences.current = false;

    async function pullPreferences(options: { seedGenerate: boolean }) {
      try {
        if (store.ensureRider) {
          await store.ensureRider();
        }
        const synced = await store.getPreferences();
        if (cancelled) {
          return;
        }
        const next: Preferences = {
          defaultMood: synced.defaultMood,
          distanceMode: synced.distanceMode,
          bikeStyle: synced.bikeStyle,
        };
        setPreferences(next);
        if (options.seedGenerate || !generateSeededFromPreferences.current) {
          applyPreferencesToGenerate(next);
        }
        setPreferencesError(null);
      } catch (error) {
        if (!cancelled) {
          setPreferencesError(
            error instanceof Error
              ? error.message
              : "Could not load Preferences",
          );
        }
      }
    }

    void pullPreferences({ seedGenerate: true });

    function onFocus() {
      void pullPreferences({ seedGenerate: false });
    }
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", onFocus);
    };
  }, [store]);

  const generateClient = createGenerateClient({
    baseUrl: config.generateBaseUrl,
    getAccessToken: async () => {
      if (!auth.configured) {
        return "dev-local";
      }
      return auth.getAccessToken();
    },
  });

  async function refreshLibrary(libraryStore: RiderSyncStore) {
    await libraryStore.ensureRider();
    setRoutes(await libraryStore.listRoutes());
    const connections = await libraryStore.listConnections();
    setGarminConnection(
      connections.find((connection) => connection.provider === "garmin") ??
        null,
    );
  }

  async function mutateLibrary(
    run: (libraryStore: RiderSyncStore) => Promise<void>,
  ) {
    if (!syncStore) {
      return;
    }
    setLibraryBusy(true);
    setLibraryError(null);
    try {
      await run(syncStore);
      await refreshLibrary(syncStore);
    } catch (error) {
      setLibraryError(
        error instanceof Error ? error.message : "Library update failed",
      );
    } finally {
      setLibraryBusy(false);
    }
  }

  useEffect(() => {
    if (!canUseLibrary || !syncStore) {
      setRoutes([]);
      setGarminConnection(null);
      return;
    }

    let cancelled = false;

    async function pull() {
      try {
        setLibraryError(null);
        await refreshLibrary(syncStore!);
      } catch (error) {
        if (!cancelled) {
          setLibraryError(
            error instanceof Error ? error.message : "Library refresh failed",
          );
        }
      }
    }

    void pull();

    function onFocus() {
      void pull();
    }

    function onVisibility() {
      if (document.visibilityState === "visible") {
        onFocus();
      }
    }

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [canUseLibrary, syncStore, session?.accountId]);

  async function onGenerate() {
    if (generateBlocked || auth.loading) {
      return;
    }
    setGenerating(true);
    setGenerateError(null);
    setSaveMessage(null);
    try {
      const result = await generateClient.generate({
        start,
        mood,
        distanceMode,
        bikeStyle,
      });
      if (!result.ok) {
        throw new Error(result.error.message);
      }
      setLocalPreview({ preview: result.preview, mood, start });
      setRouteName(defaultRouteName(mood));
    } catch (error) {
      setGenerateError(
        error instanceof Error ? error.message : "Generate failed",
      );
    } finally {
      setGenerating(false);
    }
  }

  async function onSavePreview() {
    if (!localPreview || !syncStore || !canUseLibrary) {
      return;
    }
    const name = routeName.trim();
    if (!name) {
      setLibraryError("Name your Route before saving.");
      return;
    }
    setSaveMessage(null);
    await mutateLibrary(async (libraryStore) => {
      await libraryStore.ensureRider();
      await libraryStore.createRoute({
        name,
        creationKind: "loop",
        start: localPreview.start,
        mood: localPreview.mood,
        geometry: localPreview.preview.geometry,
      });
      setSaveMessage(`Saved “${name}” to your library.`);
    });
  }

  function openExportFromPreview() {
    if (!localPreview || !canUseLibrary) {
      return;
    }
    setExportError(null);
    setExportSession({
      origin: "preview",
      name: routeName.trim() || defaultRouteName(localPreview.mood),
      mood: localPreview.mood,
      start: localPreview.start,
      geometry: localPreview.preview.geometry,
      elevation: localPreview.preview.elevation,
    });
  }

  function openExportFromLibrary(route: SyncedRoute) {
    setExportError(null);
    setExportSession({
      origin: "library",
      route,
      name: route.name,
    });
  }

  async function onExportKind(kind: ExportKind) {
    if (!exportSession || !syncStore || !canUseLibrary) {
      return;
    }
    const name = exportSession.name.trim();
    if (!name) {
      setExportError("Name your Route before exporting.");
      return;
    }

    setExportBusy(true);
    setExportError(null);
    setLibraryError(null);
    try {
      await syncStore.ensureRider();
      const input =
        exportSession.origin === "preview"
          ? {
              source: "preview" as const,
              create: {
                name,
                creationKind: "loop" as const,
                start: exportSession.start,
                mood: exportSession.mood,
                geometry: exportSession.geometry,
              },
              elevation: exportSession.elevation,
            }
          : {
              source: "library" as const,
              routeId: exportSession.route.id,
            };

      const result = await exportRouteWithKind(syncStore, input, kind, {
        garminConnectionStatus: garminConnection?.status ?? null,
      });

      if (exportSession.origin === "preview") {
        setExportSession({
          origin: "library",
          route: result.route,
          name: result.route.name,
        });
      } else {
        setExportSession({
          ...exportSession,
          route: result.route,
          name: result.route.name,
        });
      }

      if (kind === "garmin_course" && result.garmin && !result.garmin.ok) {
        setSaveMessage(
          result.garmin.reason === "inactive"
            ? "Garmin Courses publish is paused. Your Route stayed saved — use GPX meanwhile."
            : "Connect Garmin before sending a Course.",
        );
        await refreshLibrary(syncStore);
        return;
      }

      if (kind === "strava_guided") {
        setSaveMessage(
          `Saved “${result.route.name}”, downloaded GPX for Strava Routebuilder. odo does not connect to Strava or upload Activities.`,
        );
      } else if (kind === "gpx") {
        setSaveMessage(`Exported “${result.route.name}” as GPX.`);
      } else {
        setSaveMessage(
          `Exported “${result.route.name}” as ${result.route.lastExportKind}.`,
        );
      }
      setExportSession(null);
      await refreshLibrary(syncStore);

      downloadTextFile(
        `${result.route.name.replace(/[^\w.-]+/g, "-").replace(/^-|-$/g, "") || "odo-route"}.gpx`,
        result.gpx,
        "application/gpx+xml",
      );
      if (kind === "strava_guided") {
        window.open(
          STRAVA_ROUTEBUILDER_GUIDE_URL,
          "_blank",
          "noopener,noreferrer",
        );
      }
    } catch (error) {
      setExportError(
        error instanceof Error ? error.message : "Export failed",
      );
      try {
        await refreshLibrary(syncStore);
      } catch {
        /* keep export error primary */
      }
    } finally {
      setExportBusy(false);
    }
  }

  async function onSavePreferences(nextDraft: Preferences) {
    setSavingPreferences(true);
    setPreferencesError(null);
    try {
      if (store.ensureRider) {
        await store.ensureRider();
      }
      const synced = await store.upsertPreferences(nextDraft);
      const next: Preferences = {
        defaultMood: synced.defaultMood,
        distanceMode: synced.distanceMode,
        bikeStyle: synced.bikeStyle,
      };
      setPreferences(next);
      applyPreferencesToGenerate(next);
      setPreferencesOpen(false);
    } catch (error) {
      setPreferencesError(
        error instanceof Error ? error.message : "Could not save Preferences",
      );
    } finally {
      setSavingPreferences(false);
    }
  }

  function toggleSecondary(surface: SecondarySurfaceId) {
    setSecondarySurface((current) => (current === surface ? null : surface));
  }

  function closeSecondary() {
    setSecondarySurface(null);
  }

  function shellChromeButton(
    name: string,
    surface: SecondarySurfaceId | "preferences",
  ) {
    const pressed =
      surface === "preferences"
        ? preferencesOpen
        : secondarySurface === surface;
    return (
      <Button
        key={name}
        type="button"
        variant="ghost"
        size="sm"
        aria-pressed={pressed}
        onClick={() => {
          if (surface === "preferences") {
            setPreferencesOpen(true);
            return;
          }
          toggleSecondary(surface);
        }}
      >
        {name}
      </Button>
    );
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,var(--secondary),transparent_42%),linear-gradient(180deg,var(--background),var(--card))]">
      {auth.loading ? (
        <p className="p-8 text-sm text-muted-foreground" role="status">
          Checking Account…
        </p>
      ) : null}

      {showGate ? (
        <div className="mx-auto max-w-lg space-y-6 p-8">
          <div>
            <h1 className="mb-2 font-display text-3xl font-bold tracking-tight">
              odo
            </h1>
            <p className="text-muted-foreground">
              Product web shell — sign in to generate Loops.
            </p>
          </div>
          <AuthGate />
          <div>
            <Button type="button" disabled>
              Generate
            </Button>
            <p className="mt-3 text-sm text-muted-foreground">
              Generate stays off until you sign in with an Account.
            </p>
          </div>
        </div>
      ) : null}

      {!showGate && !auth.loading ? (
        <div className="control-deck">
          <aside className="ritual-rail" aria-label="Ritual rail">
            <div>
              <h1 className="font-display text-3xl font-bold tracking-tight">
                odo
              </h1>
              <p className="mt-1 font-mono text-xs text-muted-foreground">
                Start {start.latitude.toFixed(2)}, {start.longitude.toFixed(2)}{" "}
                (Carnaxide dogfood)
              </p>
            </div>

            <section
              className="space-y-4"
              aria-label="Generate ritual"
              inert={ritualInert || undefined}
            >
              <div className="space-y-2">
                <p className="text-sm font-medium">Mood</p>
                <MoodRail value={mood} onChange={setMood} />
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium">Distance</p>
                <DistanceModeControl
                  value={distanceMode}
                  onChange={setDistanceMode}
                />
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium">Bike style</p>
                <BikeStyleControl value={bikeStyle} onChange={setBikeStyle} />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  disabled={generateBlocked}
                  onClick={() => {
                    void onGenerate();
                  }}
                >
                  Generate
                </Button>
                {generating ? (
                  <p className="text-sm text-muted-foreground" role="status">
                    Generating Loop…
                  </p>
                ) : null}
              </div>
              {generateError ? (
                <p className="text-sm text-destructive" role="alert">
                  {generateError}
                </p>
              ) : null}
            </section>

            <nav
              className="flex flex-wrap gap-1"
              aria-label="Shell chrome"
            >
              {shellChromeButton("Preferences", "preferences")}
              {canUseLibrary ? shellChromeButton("Library", "library") : null}
              {canUseLibrary
                ? shellChromeButton("Connections", "connections")
                : null}
              {shellChromeButton("Account", "account")}
            </nav>
          </aside>

          <div className="preview-plane" aria-label="Preview plane">
            {secondarySurface === "library" && canUseLibrary ? (
              <SecondarySurface title="Library" onBack={closeSecondary}>
                <RouteLibrary
                  routes={routes}
                  busy={libraryBusy || exportBusy}
                  syncMode={syncMode}
                  onFavorite={(route, favorite) => {
                    void mutateLibrary((libraryStore) =>
                      libraryStore
                        .updateRoute(route.id, { favorite })
                        .then(() => undefined),
                    );
                  }}
                  onRename={(route, name) => {
                    void mutateLibrary((libraryStore) =>
                      libraryStore
                        .updateRoute(route.id, { name })
                        .then(() => undefined),
                    );
                  }}
                  onDelete={(route) => {
                    void mutateLibrary((libraryStore) =>
                      libraryStore.deleteRoute(route.id),
                    );
                  }}
                  onExport={openExportFromLibrary}
                />
              </SecondarySurface>
            ) : null}

            {secondarySurface === "connections" && canUseLibrary ? (
              <SecondarySurface title="Connections" onBack={closeSecondary}>
                <ConnectionSettings
                  garmin={garminConnection}
                  busy={libraryBusy || exportBusy}
                  onConnect={() => {
                    void mutateLibrary(async (libraryStore) => {
                      await libraryStore.ensureRider();
                      await libraryStore.upsertConnection({
                        provider: "garmin",
                        status: "connected",
                      });
                    });
                  }}
                  onDisconnect={() => {
                    void mutateLibrary(async (libraryStore) => {
                      await libraryStore.deleteConnection("garmin");
                    });
                  }}
                />
              </SecondarySurface>
            ) : null}

            {secondarySurface === "account" ? (
              <SecondarySurface title="Account" onBack={closeSecondary}>
                <AccountPanel
                  email={session?.email ?? null}
                  onSignOut={() => {
                    void auth.signOut();
                  }}
                />
              </SecondarySurface>
            ) : null}

            {secondarySurface === null ? (
              <>
                <div className="preview-plane-stage">
                  <PreviewMap
                    geometry={preview?.geometry ?? null}
                    start={start}
                    className="preview-plane-map"
                  />
                  {!preview ? (
                    <p className="place-waiting-cue" role="status">
                      Generate a loop back to Start
                    </p>
                  ) : null}
                  {preview && localPreview ? (
                    <div className="preview-plane-overlays">
                      {preview.softDegradeReason ? (
                        <p className="text-sm text-foreground" role="status">
                          {preview.softDegradeReason}
                        </p>
                      ) : null}
                      <dl
                        className="grid grid-cols-3 gap-4 font-mono text-sm"
                        aria-label="Preview stats"
                      >
                        <div>
                          <dt className="text-muted-foreground">Distance</dt>
                          <dd className="mt-1 text-foreground">
                            {formatKm(preview.distanceMeters)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Climb</dt>
                          <dd className="mt-1 text-foreground">
                            {formatClimb(preview.climbMeters)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Time</dt>
                          <dd className="mt-1 text-foreground">
                            {formatDuration(preview.durationSeconds)}
                          </dd>
                        </div>
                      </dl>
                      {canUseLibrary ? (
                        <section
                          className="flex flex-wrap items-end gap-3"
                          aria-label="Save Preview as Route"
                        >
                          <label className="flex min-w-56 flex-1 flex-col gap-1 text-sm">
                            <span className="text-muted-foreground">
                              Route name
                            </span>
                            <input
                              aria-label="Route name"
                              className="h-9 rounded-md border border-border bg-background px-3"
                              value={routeName}
                              onChange={(event) => {
                                setRouteName(event.target.value);
                              }}
                            />
                          </label>
                          <Button
                            type="button"
                            disabled={libraryBusy || exportBusy}
                            onClick={() => {
                              void onSavePreview();
                            }}
                          >
                            Save Route
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            disabled={libraryBusy || exportBusy}
                            onClick={openExportFromPreview}
                          >
                            Export
                          </Button>
                        </section>
                      ) : null}
                      {saveMessage ? (
                        <p className="text-sm text-foreground" role="status">
                          {saveMessage}
                        </p>
                      ) : null}
                      {libraryError ? (
                        <p className="text-sm text-destructive" role="alert">
                          {libraryError}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                <div className="preview-plane-about">
                  <MapAbout />
                </div>
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      <PreferencesDialog
        open={preferencesOpen}
        value={preferences}
        saving={savingPreferences}
        error={preferencesError}
        onSave={(next) => {
          void onSavePreferences(next);
        }}
        onCancel={() => {
          setPreferencesOpen(false);
          setPreferencesError(null);
        }}
      />

      {exportSession ? (
        <ExportSheet
          routeName={exportSession.name}
          nameEditable={exportSession.origin === "preview"}
          busy={exportBusy}
          error={exportError}
          garminConnectionStatus={garminConnection?.status ?? null}
          onRouteNameChange={(name) => {
            setExportSession({ ...exportSession, name });
          }}
          onExport={(kind) => {
            void onExportKind(kind);
          }}
          onCancel={() => {
            setExportSession(null);
            setExportError(null);
          }}
        />
      ) : null}
    </main>
  );
}
