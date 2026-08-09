import type { Preferences } from "@odo-bike/domain";
import { BikeStyleControl } from "./bike-style-control.js";
import { DistanceModeControl } from "./distance-mode-control.js";
import { MoodRail } from "./mood-rail.js";
import { cn } from "./lib/utils.js";

export type PreferencesFormProps = {
  value: Preferences;
  onChange: (next: Preferences) => void;
  className?: string;
};

export function PreferencesForm({
  value,
  onChange,
  className,
}: PreferencesFormProps) {
  return (
    <div className={cn("space-y-4", className)}>
      <div className="space-y-2">
        <p className="text-sm font-medium text-foreground">Default Mood</p>
        <MoodRail
          value={value.defaultMood}
          onChange={(defaultMood) => onChange({ ...value, defaultMood })}
        />
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium text-foreground">Distance</p>
        <DistanceModeControl
          value={value.distanceMode}
          onChange={(distanceMode) => onChange({ ...value, distanceMode })}
        />
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium text-foreground">Bike style</p>
        <BikeStyleControl
          value={value.bikeStyle}
          onChange={(bikeStyle) => onChange({ ...value, bikeStyle })}
        />
      </div>
    </div>
  );
}
