import type { Preferences } from "@odo-bike/domain";
import { Button, PreferencesForm } from "@odo-bike/ui";
import { useEffect, useId, useState } from "react";

export type PreferencesDialogProps = {
  open: boolean;
  value: Preferences;
  saving?: boolean;
  error?: string | null;
  onSave: (next: Preferences) => void;
  onCancel: () => void;
};

export function PreferencesDialog({
  open,
  value,
  saving = false,
  error = null,
  onSave,
  onCancel,
}: PreferencesDialogProps) {
  const titleId = useId();
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (open) {
      setDraft(value);
    }
  }, [open, value]);

  useEffect(() => {
    if (!open) {
      return;
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onCancel();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onCancel]);

  if (!open) {
    return null;
  }

  return (
    <section
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-label="Preferences"
      className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/40 p-4 sm:items-center"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
    >
      <div className="w-full max-w-md space-y-4 rounded-lg border border-border bg-background p-5 shadow-lg">
        <div className="space-y-1">
          <h2
            id={titleId}
            className="font-display text-xl font-semibold tracking-tight"
          >
            Preferences
          </h2>
          <p className="text-sm text-muted-foreground">
            Defaults for Mood, distance, and bike. This Generate still uses the
            ritual knobs until you Save.
          </p>
        </div>

        <PreferencesForm value={draft} onChange={setDraft} />

        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            disabled={saving}
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={saving}
            onClick={() => {
              onSave(draft);
            }}
          >
            Save Preferences
          </Button>
        </div>
      </div>
    </section>
  );
}
