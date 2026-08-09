import { Button } from "@odo-bike/ui";

export type ExportSheetProps = {
  routeName: string;
  busy?: boolean;
  error?: string | null;
  onRouteNameChange?: (name: string) => void;
  nameEditable?: boolean;
  onConfirmGpx: () => void;
  onCancel: () => void;
};

export function ExportSheet({
  routeName,
  busy = false,
  error = null,
  onRouteNameChange,
  nameEditable = false,
  onConfirmGpx,
  onCancel,
}: ExportSheetProps) {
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
            Download a GPX file for your bike computer or other apps. No
            Connection required — GPX is always available.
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
          Download GPX saves the Route to your library first (when needed), then
          downloads the file. If download fails after save, the Route stays.
        </p>

        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button type="button" disabled={busy} onClick={onConfirmGpx}>
            Download GPX
          </Button>
        </div>
      </div>
    </section>
  );
}
