import type {
  BikeStyle,
  Connection,
  DistanceMode,
  ExportKind,
  Mood,
  Preferences,
  Route,
  RouteCreationKind,
  RiderId,
  Start,
} from "@odo-bike/domain";

export type GenerateLoopRequest = {
  start: Start;
  mood: Mood;
  distanceMode: DistanceMode;
  bikeStyle: BikeStyle;
  seed?: string;
};

export type LoopPreview = {
  distanceMeters: number;
  climbMeters: number;
  durationSeconds: number;
  geometry: GeoJsonLineString;
  elevation: number[];
  softDegradeReason?: string;
  seed: string;
  targetDistanceKm: number;
  regionMode: "inside" | "best_effort";
};

export type GeoJsonLineString = {
  type: "LineString";
  coordinates: [number, number][];
};

export type ApiError = {
  code: "unauthorized" | "rate_limited" | "unavailable" | "dependency_down" | "bad_request";
  message: string;
  retryable: boolean;
};

export type HealthResponse = {
  status: "ok" | "degraded" | "down";
  graphhopper: "up" | "down";
};

export const GENERATE_PATH = "/v1/generate" as const;

export type PreferencesRow = Preferences & {
  riderId: RiderId;
  updatedAt: string;
};

export type RouteRow = Route;

export type ConnectionRow = Connection;

export type RouteGeometryObject = {
  path: string;
  geometry: GeoJsonLineString;
  elevation: number[];
};

export type SaveRouteFromPreviewRequest = {
  name: string;
  mood: Mood;
  bikeStyle: BikeStyle;
  start: Start;
  creationKind: RouteCreationKind;
  distanceMeters: number;
  climbMeters: number;
  durationSeconds: number;
  geometry: GeoJsonLineString;
  elevation: number[];
};

export type ExportRouteRequest = {
  routeId: string;
  kind: ExportKind;
};

export type MigrateLocalStateRequest = {
  preferences: Preferences;
  routes: Array<
    Omit<Route, "id" | "riderId" | "geometryObjectPath"> & {
      geometry: GeoJsonLineString;
      elevation: number[];
    }
  >;
};
