import type { BikeStyle, DistanceMode, Mood, Start } from "@odo-bike/domain";
import type { GeoJsonLineString } from "./geometry.js";

export const GENERATE_PATH = "/v1/generate" as const;

export type GenerateLoopRequest = {
  start: Start;
  mood: Mood;
  distanceMode: DistanceMode;
  bikeStyle: BikeStyle;
  seed?: string;
};

export type LoopPreviewRegionMode = "inside" | "best_effort";

export type LoopPreview = {
  distanceMeters: number;
  climbMeters: number;
  durationSeconds: number;
  geometry: GeoJsonLineString;
  elevation: number[];
  softDegradeReason?: string;
  seed: string;
  targetDistanceKm: number;
  regionMode: LoopPreviewRegionMode;
};

export type ApiError = {
  code:
    | "unauthorized"
    | "rate_limited"
    | "unavailable"
    | "dependency_down"
    | "bad_request";
  message: string;
  retryable: boolean;
};

export type HealthResponse = {
  status: "ok" | "degraded" | "down";
  graphhopper: "up" | "down";
};
