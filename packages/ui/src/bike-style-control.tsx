import type { BikeStyle } from "@odo-bike/domain";
import { cn } from "./lib/utils.js";

const styles: BikeStyle[] = ["Road", "Gravel"];

export type BikeStyleControlProps = {
  value: BikeStyle;
  onChange: (style: BikeStyle) => void;
  className?: string;
};

export function BikeStyleControl({
  value,
  onChange,
  className,
}: BikeStyleControlProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Bike style"
      className={cn("flex flex-wrap gap-2", className)}
    >
      {styles.map((style) => {
        const selected = style === value;
        return (
          <button
            key={style}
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
            onClick={() => onChange(style)}
          >
            {style}
          </button>
        );
      })}
    </div>
  );
}
