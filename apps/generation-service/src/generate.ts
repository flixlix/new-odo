import type { ApiError, GenerateLoopRequest, LoopPreview } from "@odo-bike/api";
import { randomUUID } from "node:crypto";
import { resolveFixtureDistanceKm } from "./fixture-router.js";
import { RouterUnavailableError, type LoopRouter } from "./router-port.js";

export type GenerateOutcome =
  | { ok: true; preview: LoopPreview }
  | { ok: false; status: number; error: ApiError };

export async function generateLoop(
  router: LoopRouter,
  request: GenerateLoopRequest,
): Promise<GenerateOutcome> {
  const seed = request.seed ?? randomUUID();
  const targetDistanceKm = resolveFixtureDistanceKm(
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

    return {
      ok: true,
      preview: {
        distanceMeters: routed.distanceMeters,
        climbMeters: routed.climbMeters,
        durationSeconds: routed.durationSeconds,
        geometry: routed.geometry,
        elevation: routed.elevation,
        softDegradeReason: routed.softDegradeReason,
      },
    };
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
