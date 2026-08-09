import type { DistanceMode } from "@odo-bike/domain";
import { cn } from "./lib/utils.js";

const modes: DistanceMode[] = ["Short", "Standard", "Long", "Auto"];

export type DistanceModeControlProps = {
  value: DistanceMode;
  onChange: (mode: DistanceMode) => void;
  className?: string;
};

export function DistanceModeControl({
  value,
  onChange,
  className,
}: DistanceModeControlProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Distance mode"
      className={cn("flex flex-wrap gap-2", className)}
    >
      {modes.map((mode) => {
        const selected = mode === value;
        return (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={selected}
            data-selected={selected ? "true" : "false"}
            className={cn(
              "rounded-md border px-3 py-1.5 font-mono text-sm transition-colors",
              selected
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-background text-foreground hover:bg-muted",
            )}
            onClick={() => onChange(mode)}
          >
            {mode}
          </button>
        );
      })}
    </div>
  );
}
