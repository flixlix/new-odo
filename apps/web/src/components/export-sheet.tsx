import {
  exportSheetActions,
  type ExportSheetAction,
} from "@odo-bike/api";
import type { ConnectionStatus, ExportKind } from "@odo-bike/domain";
import { Button } from "@odo-bike/ui";

export type ExportSheetProps = {
  routeName: string;
  busy?: boolean;
  error?: string | null;
  onRouteNameChange?: (name: string) => void;
  nameEditable?: boolean;
  garminConnectionStatus: ConnectionStatus | null;
  onExport: (kind: ExportKind) => void;
  onCancel: () => void;
};

export function ExportSheet({
  routeName,
  busy = false,
  error = null,
  onRouteNameChange,
  nameEditable = false,
  garminConnectionStatus,
  onExport,
  onCancel,
}: ExportSheetProps) {
  const actions = exportSheetActions({ garminConnectionStatus });

  return (
    <section
      role="dialog"
      aria-modal="true"
      aria-label="Export"
      className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/40 p-4 sm:items-center"
    >
      <div className="w-full max-w-md space-y-4 rounded-lg border border-border bg-background p-5 shadow-lg">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold tracking-tight">
            Export
          </h2>
          <p className="text-sm text-muted-foreground">
            GPX always. Garmin when connected. Strava is a guided GPX import —
            no Connection required for GPX.
          </p>
        </div>

        {nameEditable && onRouteNameChange ? (
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Route name</span>
            <input
              aria-label="Export Route name"
              className="h-9 rounded-md border border-border bg-background px-3"
              value={routeName}
              onChange={(event) => {
                onRouteNameChange(event.target.value);
              }}
            />
          </label>
        ) : (
          <p className="text-sm">
            <span className="text-muted-foreground">Route · </span>
            {routeName}
          </p>
        )}

        <p className="text-xs text-muted-foreground">
          Export saves the Route to your library first (when needed), then runs
          the chosen action. If a later step fails, the Route stays.
        </p>

        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        <ol className="space-y-3" aria-label="Export options">
          {actions.map((action, index) => (
            <ExportSheetItem
              key={action.id}
              action={action}
              index={index + 1}
              busy={busy}
              onExport={onExport}
            />
          ))}
        </ol>

        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={onCancel}
          >
            Cancel
          </Button>
        </div>
      </div>
    </section>
  );
}

function ExportSheetItem({
  action,
  index,
  busy,
  onExport,
}: {
  action: ExportSheetAction;
  index: number;
  busy: boolean;
  onExport: (kind: ExportKind) => void;
}) {
  return (
    <li className="space-y-2 border-b border-border/70 pb-3 last:border-b-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-medium">
            <span className="mr-2 font-mono text-xs text-muted-foreground">
              {index}.
            </span>
            {action.label}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {action.description}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant={index === 1 ? "default" : "outline"}
          disabled={busy || !action.enabled}
          onClick={() => {
            onExport(action.kind);
          }}
        >
          {action.id === "gpx"
            ? "Download GPX"
            : action.enabled
              ? "Continue"
              : "Unavailable"}
        </Button>
      </div>
      {action.href ? (
        <p className="text-xs text-muted-foreground">
          Guide:{" "}
          <a
            className="underline underline-offset-2"
            href={action.href}
            target="_blank"
            rel="noreferrer"
          >
            Strava Routebuilder
          </a>
        </p>
      ) : null}
    </li>
  );
}
