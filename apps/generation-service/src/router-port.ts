import type { BikeStyle, Mood, Start } from "@odo-bike/domain";
import type { GeoJsonLineString } from "@odo-bike/api";

export type RouteLoopRequest = {
  start: Start;
  mood: Mood;
  bikeStyle: BikeStyle;
  targetDistanceKm: number;
  seed: string;
};

export type RouteLoopDetails = {
  primaryRoadShare?: number;
  gravelShare?: number;
  unpavedShare?: number;
};

export type RouteLoopResult = {
  geometry: GeoJsonLineString;
  elevation: number[];
  distanceMeters: number;
  climbMeters: number;
  durationSeconds: number;
  softDegradeReason?: string;
  details?: RouteLoopDetails;
};

export type LoopRouter = {
  isUp(): Promise<boolean>;
  routeLoop(request: RouteLoopRequest): Promise<RouteLoopResult>;
};

export class RouterUnavailableError extends Error {
  readonly code = "dependency_down" as const;

  constructor(message = "GraphHopper is unavailable") {
    super(message);
    this.name = "RouterUnavailableError";
  }
}
