import type { BikeStyle, DistanceMode, Mood, Start } from "@odo-bike/domain";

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
};

export type GeoJsonLineString = {
  type: "LineString";
  coordinates: [number, number][];
};

export type ApiError = {
  code: "unauthorized" | "rate_limited" | "unavailable" | "dependency_down";
  message: string;
  retryable: boolean;
};

export type HealthResponse = {
  status: "ok" | "degraded" | "down";
  graphhopper: "up" | "down";
};
