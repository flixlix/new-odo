import type { LatLon } from '@odo/contract';

import { ascentAndDescent } from './elevation.ts';
import type { ElevationSample } from './elevation.ts';
import { distanceBetween } from './geo.ts';

/** Metres above sea level at a place. */
export type HeightAt = (place: LatLon) => number;

/** The heights of all land within `reach` metres of a place, or `null` where they are not known. */
export type TerrainFinder = (around: LatLon, reach: number) => Promise<HeightAt | null>;

/** What a loop through some waypoints would be like, going by the lie of the land. */
export type Outlook = {
  /** Metres of ascent per kilometre. */
  readonly climbing: number;
  /** Share of the way, 0 to 1, that lies on a lake. */
  readonly water: number;
};

/** Metres between one look at the land and the next. */
const STEP = 300;

/** Roads go around the smaller ups and downs, so only rises of at least this many metres count. */
const WORTH_A_ROAD = 12;

/**
 * Roads climb this share of what the straight line does, as they look for the easy way through hills,
 * and a little even where the land is flat. Measured on 99 loops around five towns in Germany.
 */
const ROADS_CLIMB = 0.37;
const ALWAYS = 1;

/** Lakes are level in terrain models, and land hardly ever is for this many steps. */
const LEVEL = 0.4;
const LAKE_STEPS = 4;

const isOnLake = (samples: readonly ElevationSample[], index: number): boolean => {
  const around = samples.slice(Math.max(0, index - LAKE_STEPS / 2), index + LAKE_STEPS / 2 + 1);
  const heights = around.map(({ elevation }) => elevation);
  return around.length > LAKE_STEPS && Math.max(...heights) - Math.min(...heights) < LEVEL;
};

export const outlookOf = (heightAt: HeightAt, waypoints: readonly LatLon[]): Outlook => {
  const samples: ElevationSample[] = [];
  let at = 0;
  for (const [index, to] of waypoints.entries()) {
    const from = waypoints[index - 1] ?? to;
    const length = distanceBetween(from, to);
    const steps = Math.max(1, Math.round(length / STEP));
    for (let step = 1; step <= steps; step += 1) {
      const share = step / steps;
      const place = {
        lat: from.lat + (to.lat - from.lat) * share,
        lon: from.lon + (to.lon - from.lon) * share,
      };
      samples.push({ at: at + length * share, elevation: heightAt(place) });
    }
    at += length;
  }
  const { ascent } = ascentAndDescent(samples, WORTH_A_ROAD);
  return {
    climbing: at > 0 ? ALWAYS + (ascent / (at / 1000)) * ROADS_CLIMB : 0,
    water: samples.filter((_, index) => isOnLake(samples, index)).length / Math.max(1, samples.length),
  };
};
