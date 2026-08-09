export const moods = ["Scenic", "Quiet", "Hills", "Easy"] as const;

export type Mood = (typeof moods)[number];

export type DistanceMode = "Short" | "Standard" | "Long" | "Auto";

export type BikeStyle = "Road" | "Gravel";

export type Start = {
  latitude: number;
  longitude: number;
};

export type Preferences = {
  defaultMood: Mood;
  distanceMode: DistanceMode;
  bikeStyle: BikeStyle;
};

export const defaultPreferences: Preferences = {
  defaultMood: "Scenic",
  distanceMode: "Auto",
  bikeStyle: "Road",
};
