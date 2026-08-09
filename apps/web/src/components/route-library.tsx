import {
  filterSyncedRoutes,
  type RouteLibraryFilter,
  type SyncedRoute,
} from "@odo-bike/api";
import { moods, type Mood } from "@odo-bike/domain";
import { Button } from "@odo-bike/ui";
import { useState } from "react";

export type RouteLibraryProps = {
  routes: SyncedRoute[];
  busy?: boolean;
  syncMode: "supabase" | "local";
  onFavorite: (route: SyncedRoute, favorite: boolean) => void;
  onRename: (route: SyncedRoute, name: string) => void;
  onDelete: (route: SyncedRoute) => void;
  onExport: (route: SyncedRoute) => void;
};

export function RouteLibrary({
  routes,
  busy = false,
  syncMode,
  onFavorite,
  onRename,
  onDelete,
  onExport,
}: RouteLibraryProps) {
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [mood, setMood] = useState<Mood | "">("");
  const [dateWindow, setDateWindow] = useState<"all" | "7" | "30">("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");

  const filter: RouteLibraryFilter = {
    favoritesOnly,
    mood: mood || null,
    updatedWithinDays:
      dateWindow === "all" ? null : Number.parseInt(dateWindow, 10),
  };
  const visible = filterSyncedRoutes(routes, filter);

  return (
    <section className="space-y-4" aria-label="Route library">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight">
            Library
          </h2>
          <p className="text-sm text-muted-foreground">
            {syncMode === "supabase"
              ? "Saved Routes sync for this Rider. Newest first by date."
              : "Local dogfood library (Supabase sync not configured). Newest first by date."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={favoritesOnly}
              onChange={(event) => {
                setFavoritesOnly(event.target.checked);
              }}
            />
            Favorites
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Mood</span>
            <select
              aria-label="Filter by Mood"
              className="h-9 rounded-md border border-border bg-background px-2"
              value={mood}
              onChange={(event) => {
                setMood(event.target.value as Mood | "");
              }}
            >
              <option value="">All</option>
              {moods.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Date</span>
            <select
              aria-label="Filter by date"
              className="h-9 rounded-md border border-border bg-background px-2"
              value={dateWindow}
              onChange={(event) => {
                setDateWindow(event.target.value as "all" | "7" | "30");
              }}
            >
              <option value="all">Any time</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
            </select>
          </label>
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No saved Routes yet. Save a Preview to build your library.
        </p>
      ) : (
        <ul className="space-y-3">
          {visible.map((route) => (
            <li
              key={route.id}
              className="flex flex-wrap items-center gap-3 border-b border-border/70 py-3"
            >
              <div className="min-w-0 flex-1">
                {editingId === route.id ? (
                  <form
                    className="flex flex-wrap items-center gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const next = draftName.trim();
                      if (!next) {
                        return;
                      }
                      onRename(route, next);
                      setEditingId(null);
                    }}
                  >
                    <input
                      aria-label="Route name"
                      className="h-9 min-w-48 flex-1 rounded-md border border-border bg-background px-3"
                      value={draftName}
                      onChange={(event) => {
                        setDraftName(event.target.value);
                      }}
                    />
                    <Button type="submit" size="sm" disabled={busy}>
                      Save name
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => {
                        setEditingId(null);
                      }}
                    >
                      Cancel
                    </Button>
                  </form>
                ) : (
                  <>
                    <p className="truncate font-medium">{route.name}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {route.mood} · {route.creationKind} ·{" "}
                      {new Date(route.updatedAt).toLocaleString()}
                      {route.lastExportKind
                        ? ` · exported ${route.lastExportKind}`
                        : ""}
                    </p>
                  </>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={route.favorite ? "secondary" : "outline"}
                  disabled={busy}
                  onClick={() => {
                    onFavorite(route, !route.favorite);
                  }}
                >
                  {route.favorite ? "Favorited" : "Favorite"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    onExport(route);
                  }}
                >
                  Export
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    setEditingId(route.id);
                    setDraftName(route.name);
                  }}
                >
                  Rename
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    onExport(route);
                  }}
                >
                  Export
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={busy}
                  onClick={() => {
                    onDelete(route);
                  }}
                >
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
