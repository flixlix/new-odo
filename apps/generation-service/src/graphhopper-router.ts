import type { BikeStyle, Mood } from "@odo-bike/domain";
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
    coordinates?: [number, number][];
  };
  details?: {
    elevation?: Array<[number, number, number]>;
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

function bikeStylePriority(bikeStyle: BikeStyle) {
  if (bikeStyle === "Gravel") {
    return [
      { if: "surface == PAVED", multiply_by: "0.15" },
      { if: "highway == motorway", multiply_by: "0" },
      { if: "road_class == MOTORWAY", multiply_by: "0" },
    ];
  }
  return [
    { if: "road_class == TRACK", multiply_by: "0.15" },
    { if: "surface == GRAVEL", multiply_by: "0.2" },
    { if: "surface == DIRT", multiply_by: "0.15" },
    { if: "highway == motorway", multiply_by: "0" },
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
      return [{ if: "true", multiply_by: "1" }];
    case "Easy":
      return [
        { if: "road_class == TRACK", multiply_by: "0.4" },
        { if: "road_class == PATH", multiply_by: "0.5" },
      ];
    case "Scenic":
      return [
        { if: "road_class == MOTORWAY", multiply_by: "0" },
        { if: "road_class == TRUNK", multiply_by: "0.45" },
        { if: "road_environment == RURAL", multiply_by: "1.15" },
      ];
  }
}

function buildCustomModel(mood: Mood, bikeStyle: BikeStyle) {
  return {
    priority: [...bikeStylePriority(bikeStyle), ...moodPriority(mood)],
  };
}

function pathDetails(path: GraphHopperPath): RouteLoopDetails {
  const coordinates = path.points?.coordinates ?? [];
  return {
    primaryRoadShare: shareForDetail(
      path.details?.road_class,
      coordinates.length,
      (value) => value === "primary" || value === "PRIMARY" || value === "trunk",
    ),
    gravelShare: shareForDetail(
      path.details?.surface,
      coordinates.length,
      (value) => value.toLowerCase().includes("gravel"),
    ),
    unpavedShare: shareForDetail(
      path.details?.surface,
      coordinates.length,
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
        throw new RouterUnavailableError(
          `GraphHopper responded ${response.status}`,
        );
      }

      const payload = (await response.json()) as GraphHopperResponse;
      const path = payload.paths?.[0];
      const coordinates = path?.points?.coordinates;
      if (!path || !coordinates || coordinates.length < 2) {
        throw new RouterUnavailableError("GraphHopper returned no path");
      }

      const elevation =
        path.details?.elevation?.map((entry) => entry[2] ?? 0) ??
        coordinates.map(() => 0);

      return {
        geometry: { type: "LineString", coordinates },
        elevation,
        distanceMeters: Math.round(path.distance ?? 0),
        climbMeters: Math.round(path.ascend ?? 0),
        durationSeconds: Math.round((path.time ?? 0) / 1000),
        details: pathDetails(path),
      };
    },
  };
}
