import type { BikeStyle, Mood } from "@odo-bike/domain";
import { isWithinServiceRegion, SERVICE_REGION } from "@odo-bike/domain";
import type { RouteLoopResult } from "./router-port.js";

export const MOOD_SOFT_THRESHOLD = 0.45;

export type ScoredLoop = {
  result: RouteLoopResult;
  seed: string;
  total: number;
  moodFit: number;
  distanceFit: number;
  serviceRegionStay: number;
  softDegradeReason?: string;
};

function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

function serviceRegionStayShare(result: RouteLoopResult): number {
  const coords = result.geometry.coordinates;
  if (coords.length === 0) return 0;
  let inside = 0;
  for (const [longitude, latitude] of coords) {
    if (isWithinServiceRegion({ latitude, longitude })) {
      inside += 1;
    }
  }
  return inside / coords.length;
}

function elevationVariance(elevation: number[]): number {
  if (elevation.length < 2) return 0;
  const mean =
    elevation.reduce((sum, value) => sum + value, 0) / elevation.length;
  const variance =
    elevation.reduce((sum, value) => sum + (value - mean) ** 2, 0) /
    elevation.length;
  return Math.sqrt(variance);
}

function moodFit(mood: Mood, result: RouteLoopResult): number {
  const climbPerKm =
    result.distanceMeters > 0
      ? result.climbMeters / (result.distanceMeters / 1000)
      : 0;
  const primaryShare = result.details?.primaryRoadShare ?? 0.35;
  const scenicSignal = clamp01(elevationVariance(result.elevation) / 80);

  switch (mood) {
    case "Hills":
      return clamp01(climbPerKm / 18);
    case "Easy":
      return clamp01(1 - climbPerKm / 14);
    case "Quiet":
      return clamp01(1 - primaryShare);
    case "Scenic":
      return clamp01(0.55 * scenicSignal + 0.45 * (1 - primaryShare * 0.5));
  }
}

function softDegradeReason(
  mood: Mood,
  bikeStyle: BikeStyle,
  moodScore: number,
): string | undefined {
  if (moodScore >= MOOD_SOFT_THRESHOLD) {
    return undefined;
  }

  if (mood === "Quiet" && bikeStyle === "Gravel") {
    return "Limited Quiet gravel network near Start — mixed in quieter paved connectors.";
  }

  switch (mood) {
    case "Quiet":
      return "Thin Quiet network near Start — mixed in busier connectors.";
    case "Hills":
      return "Limited Hills near Start — kept the climbest Loop we could find.";
    case "Easy":
      return "Few Easy options near Start — softened climb where the network allowed.";
    case "Scenic":
      return "Thin Scenic match near Start — best-effort Loop with the available network.";
  }
}

export function scoreLoopCandidate(options: {
  result: RouteLoopResult;
  seed: string;
  mood: Mood;
  bikeStyle: BikeStyle;
  targetDistanceKm: number;
}): ScoredLoop {
  const distanceFit = clamp01(
    1 -
      Math.abs(
        options.result.distanceMeters / 1000 - options.targetDistanceKm,
      ) /
        Math.max(options.targetDistanceKm, 1),
  );
  const serviceRegionStay = serviceRegionStayShare(options.result);
  const moodScore = moodFit(options.mood, options.result);
  const total =
    0.45 * moodScore + 0.35 * distanceFit + 0.2 * serviceRegionStay;

  return {
    result: options.result,
    seed: options.seed,
    total,
    moodFit: moodScore,
    distanceFit,
    serviceRegionStay,
    softDegradeReason: softDegradeReason(
      options.mood,
      options.bikeStyle,
      moodScore,
    ),
  };
}

export function isNearServiceRegion(
  start: { latitude: number; longitude: number },
  padDeg = 0.35,
): boolean {
  return (
    start.latitude >= SERVICE_REGION.minLatitude - padDeg &&
    start.latitude <= SERVICE_REGION.maxLatitude + padDeg &&
    start.longitude >= SERVICE_REGION.minLongitude - padDeg &&
    start.longitude <= SERVICE_REGION.maxLongitude + padDeg
  );
}
