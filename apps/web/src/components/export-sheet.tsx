import { Button } from "@odo-bike/ui";

type ExportSheetProps = {
  busy?: boolean;
  onExportGpx: () => void;
  onClose: () => void;
};

export function ExportSheet({ busy = false, onExportGpx, onClose }: ExportSheetProps) {
  return (
    <section
      className="space-y-3 rounded-md border border-border bg-background p-4"
      aria-label="Export"
      role="dialog"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight">
            Export
          </h2>
          <p className="text-sm text-muted-foreground">
            Saves an odo Route first, then downloads GPX. No Connection required.
            Deep Strava or Garmin publish is not part of this Export.
          </p>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
      <Button type="button" disabled={busy} onClick={onExportGpx}>
        Download GPX
      </Button>
    </section>
  );
}
