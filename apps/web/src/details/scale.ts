import type { ElevationSample } from '@odo/engine';

import type { Stretch } from '#web/lib/along.ts';

/** Per cent of the box above the highest point, where the numbers of the climbs go. */
const TOP = 20;
const BOTTOM = 94;

/** Metres. A ride with less height than this between its ends looks as flat as it feels. */
export const SMALLEST_SPAN = 150;

export type Scale = {
  readonly x: (at: number) => number;
  readonly y: (elevation: number) => number;
  /** Round heights to compare the ride with, at most `count` of them. */
  readonly heights: (count: number) => readonly number[];
};

/** Maps a stretch onto a box of 100 by 100. Heights keep the scale of the whole ride, so a zoom exaggerates nothing. */
export const scaleOf = (ride: readonly ElevationSample[], { from, to }: Stretch): Scale => {
  const elevations = ride.map(({ elevation }) => elevation);
  const min = Math.min(...elevations);
  const span = Math.max(Math.max(...elevations) - min, SMALLEST_SPAN);
  return {
    heights: (count) => {
      const step = [50, 100, 200, 250, 500].find((size) => span / size <= count) ?? 1000;
      const first = Math.ceil(min / step) * step;
      return Array.from(
        { length: Math.floor((min + span - first) / step) + 1 },
        (_, index) => first + index * step,
      );
    },
    x: (at) => ((at - from) / Math.max(1, to - from)) * 100,
    y: (elevation) => BOTTOM - ((elevation - min) / span) * (BOTTOM - TOP),
  };
};
