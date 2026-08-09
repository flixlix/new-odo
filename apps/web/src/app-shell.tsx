import {
  createGenerateClient,
  type LoopPreview,
  type RouteRow,
} from "@odo-bike/api";
import {
  defaultPreferences,
  type BikeStyle,
  type DistanceMode,
  type Mood,
  type Start,
} from "@odo-bike/domain";
import { Button, DistanceModeControl, MoodRail } from "@odo-bike/ui";
import { useEffect, useMemo, useState } from "react";
import { PreviewMap } from "./components/preview-map";
import { useAuth } from "./lib/auth";
import { getWebConfig } from "./lib/config";
import {
  downloadTextFile,
  exportRouteGpx,
  listRoutes,
  saveRouteFromPreview,
} from "./lib/library";

const START_KEY = "odo.web.lastStart";

function readLastStart(): Start | null {
  try {
    const raw = localStorage.getItem(START_KEY);
    return raw ? (JSON.parse(raw) as Start) : null;
  } catch {
    return null;
  }
}

function writeLastStart(start: Start) {
  localStorage.setItem(START_KEY, JSON.stringify(start));
}

function formatKm(meters: number) {
  return `${(meters / 1000).toFixed(1)} km`;
}

function formatClimb(meters: number) {
  return `${Math.round(meters)} m`;
}

function formatDuration(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

export function AppShell() {
  const auth = useAuth();
  const config = getWebConfig();
  const [mood, setMood] = useState<Mood>(defaultPreferences.defaultMood);
  const [distanceMode, setDistanceMode] = useState<DistanceMode>(
    defaultPreferences.distanceMode,
  );
  const [bikeStyle, setBikeStyle] = useState<BikeStyle>(
    defaultPreferences.bikeStyle,
  );
  const [start, setStart] = useState<Start | null>(() => readLastStart());
  const [preview, setPreview] = useState<LoopPreview | null>(null);
  const [routes, setRoutes] = useState<RouteRow[]>([]);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const generateClient = useMemo(
    () =>
      createGenerateClient({
        baseUrl: config.generateBaseUrl,
        getAccessToken: () => auth.getAccessToken(),
      }),
    [auth, config.generateBaseUrl],
  );

  const canGenerate = Boolean(start) && (!auth.configured || Boolean(auth.session));

  useEffect(() => {
    const riderId = auth.session?.user.id ?? null;
    void listRoutes(auth.client, riderId)
      .then(setRoutes)
      .catch((error: unknown) => {
        setStatus(error instanceof Error ? error.message : "Library load failed");
      });
  }, [auth.client, auth.session]);

  async function locateStart() {
    setBusy(true);
    setStatus(null);
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10_000,
        });
      });
      const next = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
      setStart(next);
      writeLastStart(next);
    } catch {
      setStatus("Could not read current location. Drop a pin instead.");
    } finally {
      setBusy(false);
    }
  }

  function pickStart(next: Start) {
    setStart(next);
    writeLastStart(next);
  }

  async function onGenerate(seed?: string) {
    if (!start) {
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      if (!auth.configured) {
        const response = await fetch(`${config.generateBaseUrl}/v1/generate`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: "Bearer dev-local",
          },
          body: JSON.stringify({
            start,
            mood,
            distanceMode,
            bikeStyle,
            seed,
          }),
        });
        if (!response.ok) {
          const error = (await response.json()) as { message?: string };
          throw new Error(error.message ?? "Generate failed");
        }
        setPreview((await response.json()) as LoopPreview);
        return;
      }

      const result = await generateClient.generate({
        start,
        mood,
        distanceMode,
        bikeStyle,
        seed,
      });
      if (!result.ok) {
        throw new Error(result.error.message);
      }
      setPreview(result.preview);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Generate failed");
    } finally {
      setBusy(false);
    }
  }

  async function onSaveAndExportGpx() {
    if (!preview || !start) {
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      const riderId = auth.session?.user.id ?? null;
      const saved = await saveRouteFromPreview(auth.client, riderId, {
        name: `${mood} loop`,
        mood,
        bikeStyle,
        start,
        creationKind: "loop",
        distanceMeters: preview.distanceMeters,
        climbMeters: preview.climbMeters,
        durationSeconds: preview.durationSeconds,
        geometry: preview.geometry,
        elevation: preview.elevation,
      });
      const { gpx, route } = await exportRouteGpx(auth.client, riderId, saved);
      downloadTextFile(`${route.name.replaceAll(" ", "-").toLowerCase()}.gpx`, gpx);
      setRoutes(await listRoutes(auth.client, riderId));
      setStatus("Saved Route and downloaded GPX.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Export failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-8 p-6 md:p-10">
      <header className="animate-[fade-rise_400ms_ease-out]">
        <h1 className="font-display text-4xl font-bold tracking-tight">odo</h1>
        <p className="mt-2 max-w-xl text-muted-foreground">
          Start → Mood → Generate a surprise Loop. Preview stays local until you save
          or Export.
        </p>
      </header>

      {auth.configured && !auth.session ? (
        <section className="space-y-3 rounded-md border border-border p-4">
          <h2 className="font-display text-lg font-semibold">Sign in to generate</h2>
          <p className="text-sm text-muted-foreground">
            Web generate requires an Account. Email OTP is the passwordless path.
          </p>
          <form
            className="flex flex-col gap-3 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              void auth.signInWithOtp(email).then(({ error }) => {
                setStatus(error ?? "Check your email for the OTP link.");
              });
            }}
          >
            <input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className="h-9 flex-1 rounded-md border border-input bg-background px-3 text-sm"
            />
            <Button type="submit">Email OTP</Button>
          </form>
        </section>
      ) : null}

      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" disabled={busy} onClick={() => void locateStart()}>
            Use my location
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() => pickStart({ latitude: 38.72, longitude: -9.24 })}
          >
            Dogfood: Carnaxide
          </Button>
          {start ? (
            <p className="font-mono text-xs text-muted-foreground">
              Start {start.latitude.toFixed(4)}, {start.longitude.toFixed(4)}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Use my location or click the map to set Start. Generate stays off until Start is chosen.
            </p>
          )}
        </div>
        {!auth.configured ? (
          <p className="text-sm text-muted-foreground">
            Local dogfood mode (no Supabase env). Production web requires Account before generate.
          </p>
        ) : null}

        <div className="space-y-2">
          <p className="text-sm font-medium">Mood</p>
          <MoodRail value={mood} onChange={setMood} />
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Distance</p>
          <DistanceModeControl value={distanceMode} onChange={setDistanceMode} />
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Bike style</p>
          <div className="flex gap-2">
            {(["Road", "Gravel"] as const).map((style) => (
              <Button
                key={style}
                type="button"
                size="sm"
                variant={bikeStyle === style ? "default" : "outline"}
                onClick={() => setBikeStyle(style)}
              >
                {style}
              </Button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            disabled={!canGenerate || busy}
            onClick={() => void onGenerate()}
          >
            Generate
          </Button>
          {preview ? (
            <>
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => void onGenerate(crypto.randomUUID())}
              >
                Shuffle
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void onSaveAndExportGpx()}
              >
                Save + Export GPX
              </Button>
            </>
          ) : null}
          {auth.session ? (
            <Button type="button" variant="ghost" onClick={() => void auth.signOut()}>
              Sign out
            </Button>
          ) : null}
        </div>
        {status ? <p className="text-sm text-muted-foreground">{status}</p> : null}
        {preview?.softDegradeReason ? (
          <p className="text-sm text-foreground">{preview.softDegradeReason}</p>
        ) : null}
      </section>

      <section className="space-y-3">
        <PreviewMap
          geometry={preview?.geometry ?? null}
          start={start}
          onPickStart={pickStart}
        />
        {preview ? (
          <>
            <dl className="grid grid-cols-2 gap-3 font-mono text-sm sm:grid-cols-4">
              <div>
                <dt className="text-muted-foreground">Distance</dt>
                <dd>{formatKm(preview.distanceMeters)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Climb</dt>
                <dd>{formatClimb(preview.climbMeters)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Time</dt>
                <dd>{formatDuration(preview.durationSeconds)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Region</dt>
                <dd>{preview.regionMode}</dd>
              </div>
            </dl>
            <svg
              viewBox="0 0 100 24"
              className="h-12 w-full text-foreground"
              role="img"
              aria-label="Elevation profile"
              preserveAspectRatio="none"
            >
              <polyline
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                points={preview.elevation
                  .map((value, index, all) => {
                    const min = Math.min(...all);
                    const max = Math.max(...all);
                    const range = Math.max(max - min, 1);
                    const x = (index / Math.max(all.length - 1, 1)) * 100;
                    const y = 22 - ((value - min) / range) * 20;
                    return `${x},${y}`;
                  })
                  .join(" ")}
              />
            </svg>
          </>
        ) : null}
        <p className="text-xs text-muted-foreground">
          Map data © OpenStreetMap contributors · style via OpenFreeMap dogfood stack.
          Commercial ship uses Stadia Starter+ (ADR-0003).
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold">Library</h2>
        {routes.length === 0 ? (
          <p className="text-sm text-muted-foreground">No saved Routes yet.</p>
        ) : (
          <ul className="space-y-2">
            {routes.map((route) => (
              <li
                key={route.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-2 text-sm"
              >
                <div>
                  <p className="font-medium">{route.name}</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {route.mood} · {formatKm(route.distanceMeters)}
                    {route.lastExportKind ? ` · exported ${route.lastExportKind}` : ""}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <style>{`
        @keyframes fade-rise {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </main>
  );
}
