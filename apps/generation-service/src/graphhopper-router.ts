import {
  RouterUnavailableError,
  type LoopRouter,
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
  };
};

type GraphHopperResponse = {
  paths?: GraphHopperPath[];
};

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
        custom_model: {
          priority: [
            ...(request.bikeStyle === "Gravel"
              ? [
                  { if: "surface == PAVED", multiply_by: "0.1" },
                  { if: "highway == motorway", multiply_by: "0" },
                ]
              : [
                  { if: "road_class == TRACK", multiply_by: "0.2" },
                  { if: "surface == GRAVEL", multiply_by: "0.2" },
                ]),
            ...(request.mood === "Quiet"
              ? [{ if: "road_class == PRIMARY", multiply_by: "0.4" }]
              : []),
            ...(request.mood === "Hills"
              ? [{ if: "true", multiply_by: "1" }]
              : []),
          ],
        },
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
      };
    },
  };
}

function hashToInt(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash % 1_000_000;
}
