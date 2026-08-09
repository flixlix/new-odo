import type {
  BikeStyle,
  DistanceMode,
  Mood,
  Preferences,
} from "@odo-bike/domain";
import { defaultPreferences } from "@odo-bike/domain";

export type GenerateKnobs = {
  mood: Mood;
  distanceMode: DistanceMode;
  bikeStyle: BikeStyle;
};

export function knobsFromPreferences(
  preferences: Preferences = defaultPreferences,
): GenerateKnobs {
  return {
    mood: preferences.defaultMood,
    distanceMode: preferences.distanceMode,
    bikeStyle: preferences.bikeStyle,
  };
}

export function mergeGenerateKnobs(
  preferences: Preferences,
  override?: Partial<GenerateKnobs>,
): GenerateKnobs {
  const base = knobsFromPreferences(preferences);
  return {
    mood: override?.mood ?? base.mood,
    distanceMode: override?.distanceMode ?? base.distanceMode,
    bikeStyle: override?.bikeStyle ?? base.bikeStyle,
  };
}
