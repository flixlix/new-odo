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

export const routeCreationKinds = ["loop", "custom"] as const;
export type RouteCreationKind = (typeof routeCreationKinds)[number];

export const exportKinds = ["gpx", "garmin_course", "strava_guided"] as const;
export type ExportKind = (typeof exportKinds)[number];

export type RiderId = string;
export type AccountId = string;
export type RouteId = string;

export type ConnectionProvider = "garmin";

export type Connection = {
  id: string;
  riderId: RiderId;
  provider: ConnectionProvider;
  status: "inactive" | "active";
  updatedAt: string;
};

export type Route = {
  id: RouteId;
  riderId: RiderId;
  name: string;
  favorite: boolean;
  creationKind: RouteCreationKind;
  mood: Mood;
  bikeStyle: BikeStyle;
  start: Start;
  distanceMeters: number;
  climbMeters: number;
  durationSeconds: number;
  geometryObjectPath: string;
  lastExportedAt?: string;
  lastExportKind?: ExportKind;
  createdAt: string;
  updatedAt: string;
};

export type Preview = {
  mood: Mood;
  bikeStyle: BikeStyle;
  start: Start;
  distanceMeters: number;
  climbMeters: number;
  durationSeconds: number;
  geometry: {
    type: "LineString";
    coordinates: [number, number][];
  };
  elevation: number[];
  softDegradeReason?: string;
  seed: string;
};

export const SERVICE_REGION = {
  name: "mainland-portugal",
  minLatitude: 36.95,
  maxLatitude: 42.15,
  minLongitude: -9.55,
  maxLongitude: -6.15,
} as const;

const DISCRETE_DISTANCE_KM: Record<Exclude<DistanceMode, "Auto">, number> = {
  Short: 30,
  Standard: 50,
  Long: 80,
};

const AUTO_DISTANCE_KM: Record<Mood, number> = {
  Easy: 35,
  Quiet: 45,
  Scenic: 50,
  Hills: 60,
};

export function resolveTargetDistanceKm(
  mood: Mood,
  distanceMode: DistanceMode,
): number {
  if (distanceMode === "Auto") {
    return AUTO_DISTANCE_KM[mood];
  }
  return DISCRETE_DISTANCE_KM[distanceMode];
}

export function isWithinServiceRegion(start: Start): boolean {
  return (
    start.latitude >= SERVICE_REGION.minLatitude &&
    start.latitude <= SERVICE_REGION.maxLatitude &&
    start.longitude >= SERVICE_REGION.minLongitude &&
    start.longitude <= SERVICE_REGION.maxLongitude
  );
}
