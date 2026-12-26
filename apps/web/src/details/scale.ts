import type { ElevationSample } from '@odo/engine';

import type { Stretch } from '#web/lib/along.ts';

const TOP = 22;
const BOTTOM = 96;

/** Metres. A ride with less height than this between its ends looks as flat as it feels. */
export const SMALLEST_SPAN = 150;

export type Scale = { readonly x: (at: number) => number; readonly y: (elevation: number) => number };

/** Maps a stretch onto a box of 100 by 100. Heights keep the scale of the whole ride, so a zoom exaggerates nothing. */
export const scaleOf = (ride: readonly ElevationSample[], { from, to }: Stretch): Scale => {
  const heights = ride.map(({ elevation }) => elevation);
  const min = Math.min(...heights);
  const span = Math.max(Math.max(...heights) - min, SMALLEST_SPAN);
  return {
    x: (at) => ((at - from) / Math.max(1, to - from)) * 100,
    y: (elevation) => BOTTOM - ((elevation - min) / span) * (BOTTOM - TOP),
  };
};
