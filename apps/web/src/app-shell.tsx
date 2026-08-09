import { createGenerateClient, type LoopPreview } from "@odo-bike/api";
import {
  defaultPreferences,
  type BikeStyle,
  type DistanceMode,
  type Mood,
  type Preferences,
  type Start,
} from "@odo-bike/domain";
import {
  BikeStyleControl,
  Button,
  DistanceModeControl,
  MoodRail,
  PreferencesForm,
} from "@odo-bike/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { AuthGate } from "./components/auth-gate";
import { MapAbout } from "./components/map-about";
import { PreviewMap } from "./components/preview-map";
import { useAuth } from "./lib/auth";
import { canStartGenerate, shouldShowAuthGate } from "./lib/auth-gate";
import { getWebConfig } from "./lib/config";
import { knobsFromPreferences } from "./lib/generate-knobs";
import {
  createMemoryPreferencesStore,
  createSupabasePreferencesStore,
  type PreferencesStore,
} from "./lib/preferences-store";
import { createConfiguredSupabaseClient } from "./lib/supabase-auth";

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

export type AppShellProps = {
  preferencesStore?: PreferencesStore;
};

export function AppShell({ preferencesStore }: AppShellProps = {}) {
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
  const [preview, setPreview] = useState<LoopPreview | null>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [preferencesError, setPreferencesError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [savingPreferences, setSavingPreferences] = useState(false);
  const generateSeededFromPreferences = useRef(false);
  const start = DOGFOOD_START;

  const riderId = auth.rider?.id ?? null;
  const supabaseUrl = config.supabaseUrl;
  const supabaseAnonKey = config.supabaseAnonKey;
  const store = useMemo(() => {
    if (preferencesStore) {
      return preferencesStore;
    }
    if (riderId && auth.configured) {
      const client = createConfiguredSupabaseClient({
        supabaseUrl,
        supabaseAnonKey,
      });
      return client
        ? createSupabasePreferencesStore(client, riderId)
        : createMemoryPreferencesStore(riderId);
    }
    return createMemoryPreferencesStore();
  }, [
    preferencesStore,
    riderId,
    auth.configured,
    supabaseUrl,
    supabaseAnonKey,
  ]);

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

  async function onGenerate() {
    if (!canGenerate || auth.loading) {
      return;
    }
    setGenerating(true);
    setGenerateError(null);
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
      setPreview(result.preview);
    } catch (error) {
      setGenerateError(
        error instanceof Error ? error.message : "Generate failed",
      );
    } finally {
      setGenerating(false);
    }
  }

  async function onSavePreferences() {
    setSavingPreferences(true);
    setPreferencesError(null);
    try {
      if (store.ensureRider) {
        await store.ensureRider();
      }
      const synced = await store.upsertPreferences(preferences);
      const next: Preferences = {
        defaultMood: synced.defaultMood,
        distanceMode: synced.distanceMode,
        bikeStyle: synced.bikeStyle,
      };
      setPreferences(next);
      applyPreferencesToGenerate(next);
    } catch (error) {
      setPreferencesError(
        error instanceof Error ? error.message : "Could not save Preferences",
      );
    } finally {
      setSavingPreferences(false);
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
                ? "Signed in — Preferences drive Generate unless you change Mood, distance, or bike style for this Preview."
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
          <>
            <section className="space-y-4" aria-label="Preferences">
              <h2 className="font-display text-xl font-semibold tracking-tight">
                Preferences
              </h2>
              <PreferencesForm value={preferences} onChange={setPreferences} />
              <Button
                type="button"
                variant="outline"
                disabled={savingPreferences}
                onClick={() => {
                  void onSavePreferences();
                }}
              >
                Save Preferences
              </Button>
              {preferencesError ? (
                <p className="text-sm text-destructive" role="alert">
                  {preferencesError}
                </p>
              ) : null}
            </section>

            <section className="space-y-4" aria-label="Generate ritual">
              <h2 className="font-display text-xl font-semibold tracking-tight">
                Generate
              </h2>
              <p className="text-sm text-muted-foreground">
                Change Mood, distance, or bike style for this Preview only —
                saved Preferences stay as defaults.
              </p>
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
          </>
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

        {preview?.softDegradeReason ? (
          <p className="text-sm text-foreground" role="status">
            {preview.softDegradeReason}
          </p>
        ) : null}

        {preview ? (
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
        ) : null}

        <MapAbout />
      </div>
    </main>
  );
}
