import type { ApiError, GenerateLoopRequest, LoopPreview } from "@odo-bike/api";
import {
  isWithinServiceRegion,
  resolveTargetDistanceKm,
} from "@odo-bike/domain";
import { randomUUID } from "node:crypto";
import {
  RouterUnavailableError,
  type LoopRouter,
  type RouteLoopResult,
} from "./router-port.js";
import { isNearServiceRegion, scoreLoopCandidate } from "./score-loop.js";

export type GenerateOutcome =
  | { ok: true; preview: LoopPreview }
  | { ok: false; status: number; error: ApiError };

export const DEFAULT_CANDIDATE_COUNT = 5;

function candidateSeeds(baseSeed: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) =>
    index === 0 ? baseSeed : `${baseSeed}:${index}`,
  );
}

export async function generateLoop(
  router: LoopRouter,
  request: GenerateLoopRequest,
  options?: { candidateCount?: number },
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
  const candidateCount = Math.max(
    1,
    options?.candidateCount ?? DEFAULT_CANDIDATE_COUNT,
  );

  const results: { seed: string; result: RouteLoopResult }[] = [];
  let sawDependencyFailure = false;

  for (const candidateSeed of candidateSeeds(seed, candidateCount)) {
    try {
      const result = await router.routeLoop({
        start: request.start,
        mood: request.mood,
        bikeStyle: request.bikeStyle,
        targetDistanceKm,
        seed: candidateSeed,
      });
      results.push({ seed: candidateSeed, result });
    } catch (error) {
      if (error instanceof RouterUnavailableError) {
        sawDependencyFailure = true;
        continue;
      }
      throw error;
    }
  }

  if (results.length === 0) {
    if (sawDependencyFailure) {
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

  const scored = results.map(({ seed: candidateSeed, result }) =>
    scoreLoopCandidate({
      result,
      seed: candidateSeed,
      mood: request.mood,
      bikeStyle: request.bikeStyle,
      targetDistanceKm,
    }),
  );
  scored.sort((a, b) => b.total - a.total);
  const best = scored[0];
  if (!best) {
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

  const preview: LoopPreview = {
    distanceMeters: best.result.distanceMeters,
    climbMeters: best.result.climbMeters,
    durationSeconds: best.result.durationSeconds,
    geometry: best.result.geometry,
    elevation: best.result.elevation,
    softDegradeReason:
      best.result.softDegradeReason ?? best.softDegradeReason,
    seed,
    targetDistanceKm,
    regionMode: inside ? "inside" : "best_effort",
  };

  return { ok: true, preview };
}
