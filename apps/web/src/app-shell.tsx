import {
  createGenerateClient,
  createMemoryRiderSyncStore,
  type LoopPreview,
  type RiderSyncStore,
  type SyncedRoute,
} from "@odo-bike/api";
import { defaultPreferences, type Mood, type Start } from "@odo-bike/domain";
import { Button, MoodRail } from "@odo-bike/ui";
import { useEffect, useMemo, useState } from "react";
import { AuthGate } from "./components/auth-gate";
import { MapAbout } from "./components/map-about";
import { PreviewMap } from "./components/preview-map";
import { RouteLibrary } from "./components/route-library";
import { useAuth } from "./lib/auth";
import { canStartGenerate, shouldShowAuthGate } from "./lib/auth-gate";
import { getWebConfig } from "./lib/config";
import { createConfiguredSupabaseClient } from "./lib/supabase-auth";
import { createSupabaseRiderSyncStore } from "./lib/supabase-rider-sync-store";

const DOGFOOD_START: Start = { latitude: 38.72, longitude: -9.24 };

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
};

export function AppShell({ syncStore: injectedStore }: AppShellProps = {}) {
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

  const memoryStore = useMemo(
    () =>
      createMemoryRiderSyncStore({
        riderId: auth.rider?.id ?? "local-dogfood",
      }),
    [auth.rider?.id],
  );

  const supabaseStore = useMemo(
    () =>
      supabaseClient ? createSupabaseRiderSyncStore(supabaseClient) : null,
    [supabaseClient],
  );

  const syncStore =
    injectedStore !== undefined
      ? injectedStore
      : (supabaseStore ?? memoryStore);

  const canUseLibrary = Boolean(syncStore) && !showGate && !auth.loading;

  const [mood, setMood] = useState<Mood>(defaultPreferences.defaultMood);
  const [preview, setPreview] = useState<LoopPreview | null>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [routeName, setRouteName] = useState(defaultRouteName(defaultPreferences.defaultMood));
  const [routes, setRoutes] = useState<SyncedRoute[]>([]);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [libraryBusy, setLibraryBusy] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const start = DOGFOOD_START;

  const generateClient = createGenerateClient({
    baseUrl: config.generateBaseUrl,
    getAccessToken: async () => {
      if (!auth.configured) {
        return "dev-local";
      }
      return auth.getAccessToken();
    },
  });

  async function refreshLibrary(store: RiderSyncStore) {
    await store.ensureRider();
    setRoutes(await store.listRoutes());
  }

  useEffect(() => {
    if (!canUseLibrary || !syncStore) {
      setRoutes([]);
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

  useEffect(() => {
    setRouteName(defaultRouteName(mood));
  }, [mood]);

  async function onGenerate() {
    if (!canGenerate || auth.loading) {
      return;
    }
    setGenerating(true);
    setGenerateError(null);
    setSaveMessage(null);
    try {
      const result = await generateClient.generate({
        start,
        mood,
        distanceMode: defaultPreferences.distanceMode,
        bikeStyle: defaultPreferences.bikeStyle,
      });
      if (!result.ok) {
        throw new Error(result.error.message);
      }
      setPreview(result.preview);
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
    if (!preview || !syncStore || !canUseLibrary) {
      return;
    }
    const name = routeName.trim();
    if (!name) {
      setLibraryError("Name your Route before saving.");
      return;
    }
    setLibraryBusy(true);
    setLibraryError(null);
    setSaveMessage(null);
    try {
      await syncStore.ensureRider();
      await syncStore.createRoute({
        name,
        creationKind: "loop",
        start,
        mood,
        geometry: preview.geometry,
      });
      await refreshLibrary(syncStore);
      setSaveMessage(`Saved “${name}” to your library.`);
    } catch (error) {
      setLibraryError(
        error instanceof Error ? error.message : "Save Route failed",
      );
    } finally {
      setLibraryBusy(false);
    }
  }

  async function onFavorite(route: SyncedRoute, favorite: boolean) {
    if (!syncStore) {
      return;
    }
    setLibraryBusy(true);
    setLibraryError(null);
    try {
      await syncStore.updateRoute(route.id, { favorite });
      await refreshLibrary(syncStore);
    } catch (error) {
      setLibraryError(
        error instanceof Error ? error.message : "Favorite update failed",
      );
    } finally {
      setLibraryBusy(false);
    }
  }

  async function onRename(route: SyncedRoute, name: string) {
    if (!syncStore) {
      return;
    }
    setLibraryBusy(true);
    setLibraryError(null);
    try {
      await syncStore.updateRoute(route.id, { name });
      await refreshLibrary(syncStore);
    } catch (error) {
      setLibraryError(
        error instanceof Error ? error.message : "Rename failed",
      );
    } finally {
      setLibraryBusy(false);
    }
  }

  async function onDelete(route: SyncedRoute) {
    if (!syncStore) {
      return;
    }
    setLibraryBusy(true);
    setLibraryError(null);
    try {
      await syncStore.deleteRoute(route.id);
      await refreshLibrary(syncStore);
    } catch (error) {
      setLibraryError(
        error instanceof Error ? error.message : "Delete failed",
      );
    } finally {
      setLibraryBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,var(--secondary),transparent_42%),linear-gradient(180deg,var(--background),var(--card))] p-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="mb-2 font-display text-3xl font-bold tracking-tight">
              odo
            </h1>
            <p className="text-muted-foreground">
              {auth.rider
                ? "Signed in — pick a Mood, Generate, review the Preview, save to your library."
                : "Product web shell — sign in to generate Loops."}
            </p>
          </div>
          {auth.session ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                void auth.signOut();
              }}
            >
              Sign out
            </Button>
          ) : null}
        </div>

        {auth.loading ? (
          <p className="text-sm text-muted-foreground" role="status">
            Checking Account…
          </p>
        ) : null}

        {showGate ? <AuthGate /> : null}

        {!showGate && !auth.loading ? (
          <section className="space-y-4" aria-label="Generate ritual">
            <MoodRail value={mood} onChange={setMood} />
            <p className="font-mono text-xs text-muted-foreground">
              Start {start.latitude.toFixed(2)}, {start.longitude.toFixed(2)}{" "}
              (Carnaxide dogfood)
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                disabled={!canGenerate || generating}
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
          </section>
        ) : (
          <div>
            <Button type="button" disabled={!canGenerate || auth.loading}>
              Generate
            </Button>
            {showGate ? (
              <p className="mt-3 text-sm text-muted-foreground">
                Generate stays off until you sign in with an Account.
              </p>
            ) : null}
          </div>
        )}

        {generateError ? (
          <p className="text-sm text-destructive" role="alert">
            {generateError}
          </p>
        ) : null}

        <PreviewMap geometry={preview?.geometry ?? null} start={start} />

        {preview ? (
          <>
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
                  <span className="text-muted-foreground">Route name</span>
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
                  disabled={libraryBusy}
                  onClick={() => {
                    void onSavePreview();
                  }}
                >
                  Save Route
                </Button>
                <p className="basis-full text-xs text-muted-foreground">
                  Preview stays on this device until you save. Saved Routes keep
                  Mood, Start, loop creation, and geometry.
                </p>
              </section>
            ) : null}
          </>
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

        {canUseLibrary ? (
          <RouteLibrary
            routes={routes}
            busy={libraryBusy}
            onFavorite={(route, favorite) => {
              void onFavorite(route, favorite);
            }}
            onRename={(route, name) => {
              void onRename(route, name);
            }}
            onDelete={(route) => {
              void onDelete(route);
            }}
          />
        ) : null}

        <MapAbout />
      </div>
    </main>
  );
}
