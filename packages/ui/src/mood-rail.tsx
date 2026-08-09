import type { Mood } from "@odo-bike/domain";
import { moods } from "@odo-bike/domain";
import { cn } from "./lib/utils.js";

export type MoodRailProps = {
  value: Mood;
  onChange: (mood: Mood) => void;
  className?: string;
};

export function MoodRail({ value, onChange, className }: MoodRailProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Mood"
      className={cn("flex flex-wrap gap-2", className)}
    >
      {moods.map((mood) => {
        const selected = mood === value;
        return (
          <button
            key={mood}
            type="button"
            role="radio"
            aria-checked={selected}
            data-selected={selected ? "true" : "false"}
            className={cn(
              "rounded-md border px-3 py-1.5 font-display text-sm transition-colors",
              selected
                ? "border-transparent bg-accent text-accent-foreground"
                : "border-border bg-background text-foreground hover:bg-muted",
            )}
            onClick={() => onChange(mood)}
          >
            {mood}
          </button>
        );
      })}
    </div>
  );
}
