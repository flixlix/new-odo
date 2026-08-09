import type { DistanceMode, Mood, Start } from "@odo-bike/domain";
import {
  RouterUnavailableError,
  type LoopRouter,
  type RouteLoopRequest,
  type RouteLoopResult,
} from "./router-port.js";

export type FixtureRouter = LoopRouter & {
  setUp(next: boolean): void;
};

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

export function resolveFixtureDistanceKm(
  mood: Mood,
  distanceMode: DistanceMode,
): number {
  if (distanceMode === "Auto") {
    return AUTO_DISTANCE_KM[mood];
  }
  return DISCRETE_DISTANCE_KM[distanceMode];
}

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

export function createFixtureRouter(options?: { up?: boolean }): FixtureRouter {
  let up = options?.up ?? true;

  return {
    async isUp() {
      return up;
    },
    setUp(next: boolean) {
      up = next;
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

      return {
        geometry: { type: "LineString", coordinates },
        elevation,
        distanceMeters,
        climbMeters,
        durationSeconds,
      };
    },
  };
}
