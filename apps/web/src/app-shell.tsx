import { createGenerateClient, type LoopPreview } from "@odo-bike/api";
import { defaultPreferences, type Mood, type Start } from "@odo-bike/domain";
import { Button, MoodRail } from "@odo-bike/ui";
import { useState } from "react";
import { AuthGate } from "./components/auth-gate";
import { MapAbout } from "./components/map-about";
import { PreviewMap } from "./components/preview-map";
import { useAuth } from "./lib/auth";
import { canStartGenerate, shouldShowAuthGate } from "./lib/auth-gate";
import { getWebConfig } from "./lib/config";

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

export function AppShell() {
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

  const [mood, setMood] = useState<Mood>(defaultPreferences.defaultMood);
  const [preview, setPreview] = useState<LoopPreview | null>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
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
        distanceMode: defaultPreferences.distanceMode,
        bikeStyle: defaultPreferences.bikeStyle,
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
                ? "Signed in — pick a Mood, Generate, review the Preview."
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
