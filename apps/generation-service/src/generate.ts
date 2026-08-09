import type { ApiError, GenerateLoopRequest, LoopPreview } from "@odo-bike/api";
import {
  isWithinServiceRegion,
  resolveTargetDistanceKm,
  SERVICE_REGION,
} from "@odo-bike/domain";
import { randomUUID } from "node:crypto";
import { RouterUnavailableError, type LoopRouter } from "./router-port.js";

export type GenerateOutcome =
  | { ok: true; preview: LoopPreview }
  | { ok: false; status: number; error: ApiError };

const NEAR_REGION_PAD_DEG = 0.35;

function isNearServiceRegion(start: GenerateLoopRequest["start"]): boolean {
  return (
    start.latitude >= SERVICE_REGION.minLatitude - NEAR_REGION_PAD_DEG &&
    start.latitude <= SERVICE_REGION.maxLatitude + NEAR_REGION_PAD_DEG &&
    start.longitude >= SERVICE_REGION.minLongitude - NEAR_REGION_PAD_DEG &&
    start.longitude <= SERVICE_REGION.maxLongitude + NEAR_REGION_PAD_DEG
  );
}

export async function generateLoop(
  router: LoopRouter,
  request: GenerateLoopRequest,
): Promise<GenerateOutcome> {
  if (
    !Number.isFinite(request.start.latitude) ||
    !Number.isFinite(request.start.longitude)
  ) {
    return {
      ok: false,
      status: 400,
      error: {
        code: "bad_request",
        message: "Start must include finite latitude and longitude.",
        retryable: false,
      },
    };
  }

  const inside = isWithinServiceRegion(request.start);
  if (!inside && !isNearServiceRegion(request.start)) {
    return {
      ok: false,
      status: 422,
      error: {
        code: "unavailable",
        message:
          "Loop generation is unavailable outside the mainland Portugal Service Region.",
        retryable: false,
      },
    };
  }

  const seed = request.seed ?? randomUUID();
  const targetDistanceKm = resolveTargetDistanceKm(
    request.mood,
    request.distanceMode,
  );

  try {
    const routed = await router.routeLoop({
      start: request.start,
      mood: request.mood,
      bikeStyle: request.bikeStyle,
      targetDistanceKm,
      seed,
    });

    const preview: LoopPreview = {
      distanceMeters: routed.distanceMeters,
      climbMeters: routed.climbMeters,
      durationSeconds: routed.durationSeconds,
      geometry: routed.geometry,
      elevation: routed.elevation,
      softDegradeReason: routed.softDegradeReason,
      seed,
      targetDistanceKm,
      regionMode: inside ? "inside" : "best_effort",
    };

    return { ok: true, preview };
  } catch (error) {
    if (error instanceof RouterUnavailableError) {
      return {
        ok: false,
        status: 503,
        error: {
          code: "dependency_down",
          message: "Generation is temporarily unavailable. Retry in a moment.",
          retryable: true,
        },
      };
    }
    throw error;
  }
}
