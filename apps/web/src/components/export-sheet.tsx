import type { SyncedRoute } from "@odo-bike/api";
import { Button } from "@odo-bike/ui";

export type ExportSheetProps = {
  open: boolean;
  routeLabel: string;
  busy?: boolean;
  onClose: () => void;
  onExportGpx: () => void;
};

export function ExportSheet({
  open,
  routeLabel,
  busy = false,
  onClose,
  onExportGpx,
}: ExportSheetProps) {
  if (!open) {
    return null;
  }

  return (
    <section
      className="fixed inset-0 z-40 flex items-end justify-center bg-foreground/20 p-4 sm:items-center"
      aria-label="Export Route"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md space-y-4 rounded-lg border border-border bg-background p-5 shadow-lg">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold tracking-tight">
            Export
          </h2>
          <p className="text-sm text-muted-foreground">
            Persist “{routeLabel}” as an odo Route, then download GPX. No
            Connection required.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Button
            type="button"
            disabled={busy}
            onClick={() => {
              onExportGpx();
            }}
          >
            Download GPX
          </Button>
          <p className="text-xs text-muted-foreground">
            GPX is the reliability floor. Deep Strava or Garmin publish is not
            part of this Export.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={onClose}
        >
          Cancel
        </Button>
      </div>
    </section>
  );
}

export type ExportTarget =
  | { kind: "preview"; routeName: string }
  | { kind: "library"; route: SyncedRoute };
