import type { Start } from "@odo-bike/domain";
import {
  RouterUnavailableError,
  type LoopRouter,
  type RouteLoopRequest,
  type RouteLoopResult,
} from "./router-port.js";

function hashSeed(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function loopCoordinates(
  start: Start,
  targetDistanceKm: number,
  seed: string,
): [number, number][] {
  const points = 36;
  const radiusDeg = targetDistanceKm / 111 / (2 * Math.PI);
  const offset = (hashSeed(seed) % 360) * (Math.PI / 180);
  const coords: [number, number][] = [];

  for (let i = 0; i <= points; i += 1) {
    const angle = offset + (i / points) * Math.PI * 2;
    const lat = start.latitude + Math.sin(angle) * radiusDeg;
    const lon =
      start.longitude +
      (Math.cos(angle) * radiusDeg) /
        Math.max(Math.cos((start.latitude * Math.PI) / 180), 0.2);
    coords.push([lon, lat]);
  }

  return coords;
}

export function softDegradeReasonFor(
  request: Pick<RouteLoopRequest, "mood" | "bikeStyle">,
): string | undefined {
  if (request.bikeStyle === "Gravel" && request.mood === "Quiet") {
    return "Limited Quiet gravel network near Start — mixed in quieter paved connectors.";
  }
  return undefined;
}

export function createFixtureRouter(options?: {
  up?: boolean;
  forceSoftDegrade?: boolean;
}): LoopRouter {
  const up = options?.up ?? true;

  return {
    async isUp() {
      return up;
    },
    async routeLoop(request: RouteLoopRequest): Promise<RouteLoopResult> {
      if (!up) {
        throw new RouterUnavailableError();
      }

      const coordinates = loopCoordinates(
        request.start,
        request.targetDistanceKm,
        request.seed,
      );
      const distanceMeters = Math.round(request.targetDistanceKm * 1000);
      const climbMeters =
        request.mood === "Hills" ? 900 : request.mood === "Easy" ? 250 : 550;
      const durationSeconds = Math.round((distanceMeters / 1000 / 22) * 3600);
      const elevation = coordinates.map((_, index) => 40 + (index % 8) * 12);
      const softDegradeReason =
        options?.forceSoftDegrade
          ? "Limited Quiet gravel network near Start — mixed in quieter paved connectors."
          : softDegradeReasonFor(request);

      return {
        geometry: { type: "LineString", coordinates },
        elevation,
        distanceMeters,
        climbMeters,
        durationSeconds,
        softDegradeReason,
      };
    },
  };
}
