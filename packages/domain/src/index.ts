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

export const AUTO_DISTANCE_CLAMP_KM = { min: 25, max: 90 } as const;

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
  const target =
    distanceMode === "Auto"
      ? AUTO_DISTANCE_KM[mood]
      : DISCRETE_DISTANCE_KM[distanceMode];
  return Math.min(
    AUTO_DISTANCE_CLAMP_KM.max,
    Math.max(AUTO_DISTANCE_CLAMP_KM.min, target),
  );
}

export function isWithinServiceRegion(start: Start): boolean {
  return (
    start.latitude >= SERVICE_REGION.minLatitude &&
    start.latitude <= SERVICE_REGION.maxLatitude &&
    start.longitude >= SERVICE_REGION.minLongitude &&
    start.longitude <= SERVICE_REGION.maxLongitude
  );
}

export type AccountId = string;

export type RiderId = string;

export type Account = {
  id: AccountId;
};

export type Rider = {
  id: RiderId;
  accountId: AccountId;
};

export function riderFromAccount(accountId: AccountId): Rider {
  return { id: accountId, accountId };
}

export type RouteCreationKind = "loop" | "custom";

export type ExportKind = "gpx" | "garmin_course" | "strava_guided";

export type ConnectionProvider = "garmin";

export type ConnectionStatus = "connected" | "disconnected";

export type RouteId = string;

export type Route = {
  id: RouteId;
  riderId: RiderId;
  name: string;
  favorite: boolean;
  creationKind: RouteCreationKind;
  start: Start;
  mood: Mood;
  lastExportedAt: string | null;
  lastExportKind: ExportKind | null;
  createdAt: string;
  updatedAt: string;
};

export type Connection = {
  id: string;
  riderId: RiderId;
  provider: ConnectionProvider;
  status: ConnectionStatus;
  updatedAt: string;
};
