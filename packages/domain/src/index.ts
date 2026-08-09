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
