import type { BikeStyle, Mood } from "@odo-bike/domain";
import { climbMetersFromElevation } from "./climb-meters.js";
import {
  RouterUnavailableError,
  type LoopRouter,
  type RouteLoopDetails,
  type RouteLoopRequest,
  type RouteLoopResult,
} from "./router-port.js";

type GraphHopperPath = {
  distance?: number;
  time?: number;
  ascend?: number;
  points?: {
    coordinates?: Array<[number, number] | [number, number, number]>;
  };
  details?: {
    road_class?: Array<[number, number, string]>;
    surface?: Array<[number, number, string]>;
  };
};

type GraphHopperResponse = {
  paths?: GraphHopperPath[];
};

function hashToInt(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash % 1_000_000;
}

function shareForDetail(
  segments: Array<[number, number, string]> | undefined,
  totalPoints: number,
  predicate: (value: string) => boolean,
): number | undefined {
  if (!segments || totalPoints <= 1) return undefined;
  let matched = 0;
  for (const [from, to, value] of segments) {
    if (predicate(value)) {
      matched += Math.max(0, to - from);
    }
  }
  return matched / (totalPoints - 1);
}

function alwaysOnPriority() {
  return [{ if: "road_environment == FERRY", multiply_by: "0" }];
}

function bikeStylePriority(bikeStyle: BikeStyle) {
  if (bikeStyle === "Gravel") {
    return [
      { if: "road_class == MOTORWAY", multiply_by: "0" },
      { if: "road_class == TRUNK", multiply_by: "0" },
      { if: "surface == PAVED", multiply_by: "0.25" },
      { if: "surface == ASPHALT", multiply_by: "0.25" },
    ];
  }
  return [
    { if: "road_class == MOTORWAY", multiply_by: "0" },
    { if: "road_class == TRACK", multiply_by: "0" },
    { if: "road_class == PATH", multiply_by: "0" },
    { if: "surface == GRAVEL", multiply_by: "0" },
    { if: "surface == DIRT", multiply_by: "0" },
    { if: "surface == GROUND", multiply_by: "0" },
    { if: "surface == UNPAVED", multiply_by: "0" },
  ];
}

function moodPriority(mood: Mood) {
  switch (mood) {
    case "Quiet":
      return [
        { if: "road_class == PRIMARY", multiply_by: "0.35" },
        { if: "road_class == TRUNK", multiply_by: "0.2" },
        { if: "road_class == MOTORWAY", multiply_by: "0" },
        { if: "road_class == RESIDENTIAL", multiply_by: "1.2" },
        { if: "road_class == CYCLEWAY", multiply_by: "1.35" },
      ];
    case "Hills":
      return [
        { if: "max_slope > 2", multiply_by: "1.25" },
        { if: "average_slope > 1.5", multiply_by: "1.15" },
        { if: "road_class == CYCLEWAY", multiply_by: "1.1" },
      ];
    case "Easy":
      return [
        { if: "max_slope > 4", multiply_by: "0.35" },
        { if: "average_slope > 2", multiply_by: "0.55" },
        { if: "road_class == TRACK", multiply_by: "0" },
        { if: "road_class == PATH", multiply_by: "0" },
        { if: "road_class == RESIDENTIAL", multiply_by: "1.15" },
        { if: "road_class == CYCLEWAY", multiply_by: "1.25" },
      ];
    case "Scenic":
      return [
        { if: "road_class == MOTORWAY", multiply_by: "0" },
        { if: "road_class == TRUNK", multiply_by: "0.45" },
        { if: "road_class == CYCLEWAY", multiply_by: "1.2" },
        { if: "road_class == TERTIARY", multiply_by: "1.1" },
      ];
  }
}

function buildCustomModel(mood: Mood, bikeStyle: BikeStyle) {
  return {
    priority: [
      ...alwaysOnPriority(),
      ...bikeStylePriority(bikeStyle),
      ...moodPriority(mood),
    ],
  };
}

function pathDetails(
  path: GraphHopperPath,
  totalPoints: number,
): RouteLoopDetails {
  return {
    primaryRoadShare: shareForDetail(
      path.details?.road_class,
      totalPoints,
      (value) => value === "primary" || value === "PRIMARY" || value === "trunk",
    ),
    gravelShare: shareForDetail(
      path.details?.surface,
      totalPoints,
      (value) => value.toLowerCase().includes("gravel"),
    ),
    unpavedShare: shareForDetail(
      path.details?.surface,
      totalPoints,
      (value) => {
        const normalized = value.toLowerCase();
        return (
          normalized.includes("gravel") ||
          normalized.includes("dirt") ||
          normalized.includes("unpaved") ||
          normalized.includes("ground")
        );
      },
    ),
  };
}

export function createGraphHopperRouter(options: {
  baseUrl: string;
  fetch?: typeof fetch;
}): LoopRouter {
  const fetchImpl = options.fetch ?? fetch;
  const baseUrl = options.baseUrl.replace(/\/$/, "");

  return {
    async isUp() {
      try {
        const response = await fetchImpl(`${baseUrl}/health`, {
          method: "GET",
        });
        return response.ok;
      } catch {
        return false;
      }
    },
    async routeLoop(request: RouteLoopRequest): Promise<RouteLoopResult> {
      const body = {
        profile: "bike",
        algorithm: "round_trip",
        points: [[request.start.longitude, request.start.latitude]],
        "round_trip.distance": Math.round(request.targetDistanceKm * 1000),
        "round_trip.seed": hashToInt(request.seed),
        elevation: true,
        instructions: false,
        points_encoded: false,
        details: ["road_class", "surface"],
        custom_model: buildCustomModel(request.mood, request.bikeStyle),
        "ch.disable": true,
      };

      let response: Response;
      try {
        response = await fetchImpl(`${baseUrl}/route`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
      } catch {
        throw new RouterUnavailableError();
      }

      if (!response.ok) {
        let detail = "";
        try {
          const errorBody = (await response.json()) as { message?: string };
          detail = errorBody.message ? `: ${errorBody.message}` : "";
        } catch {
          detail = "";
        }
        throw new RouterUnavailableError(
          `GraphHopper responded ${response.status}${detail}`,
        );
      }

      const payload = (await response.json()) as GraphHopperResponse;
      const path = payload.paths?.[0];
      const rawCoordinates = path?.points?.coordinates;
      if (!path || !rawCoordinates || rawCoordinates.length < 2) {
        throw new RouterUnavailableError("GraphHopper returned no path");
      }

      const coordinates: [number, number][] = rawCoordinates.map((point) => [
        point[0],
        point[1],
      ]);
      const elevation = rawCoordinates.map((point) =>
        point.length > 2 ? (point[2] ?? 0) : 0,
      );

      return {
        geometry: { type: "LineString", coordinates },
        elevation,
        distanceMeters: Math.round(path.distance ?? 0),
        climbMeters: climbMetersFromElevation(elevation),
        durationSeconds: Math.round((path.time ?? 0) / 1000),
        details: pathDetails(path, coordinates.length),
      };
    },
  };
}
