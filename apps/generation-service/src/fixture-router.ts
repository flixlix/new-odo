import type { Start } from "@odo-bike/domain";
import {
  RouterUnavailableError,
  type LoopRouter,
  type RouteLoopRequest,
  type RouteLoopResult,
} from "./router-port.js";

export type FixtureRouter = LoopRouter & {
  setUp(next: boolean): void;
};

function hashSeed(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function moodHeadingOffset(mood: RouteLoopRequest["mood"]): number {
  switch (mood) {
    case "Scenic":
      return 0;
    case "Quiet":
      return Math.PI / 2;
    case "Hills":
      return Math.PI;
    case "Easy":
      return (3 * Math.PI) / 2;
  }
}

function loopCoordinates(
  start: Start,
  targetDistanceKm: number,
  seed: string,
  mood: RouteLoopRequest["mood"],
): [number, number][] {
  const points = 36;
  const radiusDeg = targetDistanceKm / 111 / (2 * Math.PI);
  const offset =
    (hashSeed(seed) % 360) * (Math.PI / 180) + moodHeadingOffset(mood);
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

function moodClimb(mood: RouteLoopRequest["mood"], seed: string): number {
  const wobble = (hashSeed(seed) % 120) - 60;
  switch (mood) {
    case "Hills":
      return 980 + wobble;
    case "Easy":
      return 180 + Math.abs(wobble) / 3;
    case "Quiet":
      return 420 + wobble / 2;
    case "Scenic":
      return 560 + wobble / 2;
  }
}

function moodPrimaryShare(
  mood: RouteLoopRequest["mood"],
  bikeStyle: RouteLoopRequest["bikeStyle"],
): number {
  if (mood === "Quiet" && bikeStyle === "Gravel") {
    return 0.72;
  }
  switch (mood) {
    case "Quiet":
      return 0.22;
    case "Scenic":
      return 0.3;
    case "Hills":
      return 0.4;
    case "Easy":
      return 0.35;
  }
}

export function createFixtureRouter(options?: {
  up?: boolean;
  forceSoftDegrade?: boolean;
}): FixtureRouter {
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
        request.mood,
      );
      const distanceMeters = Math.round(request.targetDistanceKm * 1000);
      const climbMeters = Math.round(moodClimb(request.mood, request.seed));
      const durationSeconds = Math.round((distanceMeters / 1000 / 22) * 3600);
      const elevation = coordinates.map((_, index) => {
        const moodBoost =
          request.mood === "Hills" ? 28 : request.mood === "Scenic" ? 18 : 10;
        return 40 + (index % 8) * moodBoost;
      });
      const primaryRoadShare = moodPrimaryShare(
        request.mood,
        request.bikeStyle,
      );

      const softDegradeReason =
        options?.forceSoftDegrade ||
        (request.bikeStyle === "Gravel" && request.mood === "Quiet")
          ? "Limited Quiet gravel network near Start — mixed in quieter paved connectors."
          : undefined;

      return {
        geometry: { type: "LineString", coordinates },
        elevation,
        distanceMeters,
        climbMeters,
        durationSeconds,
        softDegradeReason,
        details: {
          primaryRoadShare,
          gravelShare: request.bikeStyle === "Gravel" ? 0.55 : 0.1,
          unpavedShare: request.bikeStyle === "Gravel" ? 0.4 : 0.05,
        },
      };
    },
  };
}
