import type { TerrainSpan, TrackPoint } from '@odo/contract';

import { climbRate, flatSpeed, terrainFactor } from './effort.ts';
import type { RiderModel } from './effort.ts';
import { sampleElevation } from './elevation.ts';

/** When the rider is where. Up a hill a kilometre takes longer than down the other side. */
export type Clock = {
  readonly secondsAt: (at: number) => number;
  readonly positionAt: (seconds: number) => number;
};

type Mark = { readonly at: number; readonly seconds: number };

/** `y` on the line through the marks at `x`, where `x` and `y` both only ever grow. */
const between = (marks: readonly Mark[], value: number, x: keyof Mark, y: keyof Mark): number => {
  let low = 0;
  let high = marks.length - 1;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if ((marks[middle]?.[x] ?? 0) <= value) {
      low = middle;
    } else {
      high = middle;
    }
  }
  const a = marks[low] ?? { at: 0, seconds: 0 };
  const b = marks[high] ?? a;
  const length = b[x] - a[x];
  const share = length > 0 ? Math.max(0, Math.min(1, (value - a[x]) / length)) : 0;
  return a[y] + (b[y] - a[y]) * share;
};

/** Metres between two marks. */
const STEP = 250;

/** Nobody rides down a hill faster than this many times their speed on the flat. */
const FASTEST = 1.9;

/** The pace along a ride that takes `duration` seconds in all. */
export const clockOf = (
  track: readonly TrackPoint[],
  terrain: readonly TerrainSpan[],
  rider: RiderModel,
  duration: number,
): Clock => {
  const samples = sampleElevation(track, STEP);
  const metresPerSecond = flatSpeed(rider) / 3.6;
  const climbing = climbRate(rider) / 3600;
  const marks: Mark[] = [{ at: 0, seconds: 0 }];
  let seconds = 0;
  let span = 0;
  let previous = samples[0] ?? { at: 0, elevation: 0 };
  for (const sample of samples.slice(1)) {
    const middle = (previous.at + sample.at) / 2;
    while (span < terrain.length - 1 && (terrain[span]?.to ?? 0) < middle) {
      span += 1;
    }
    const length = sample.at - previous.at;
    const rise = sample.elevation - previous.elevation;
    const speed = metresPerSecond * terrainFactor(terrain[span]?.kind ?? 'unknown', rider.bike);
    const downhill = Math.min(FASTEST, 1 + (Math.max(0, -rise) / Math.max(1, length)) * 18);
    seconds += length / (speed * downhill) + Math.max(0, rise) / climbing;
    marks.push({ at: sample.at, seconds });
    previous = sample;
  }
  const scale = seconds > 0 ? duration / seconds : 1;
  const scaled = marks.map((mark) => ({ at: mark.at, seconds: mark.seconds * scale }));
  return {
    positionAt: (value) => between(scaled, value, 'seconds', 'at'),
    secondsAt: (value) => between(scaled, value, 'at', 'seconds'),
  };
};
