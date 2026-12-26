import type { ElevationSample } from '@odo/engine';

import type { Stretch } from '#web/lib/along.ts';

const TOP = 8;
const BOTTOM = 92;

export type Scale = { readonly x: (at: number) => number; readonly y: (elevation: number) => number };

/** Maps a stretch of the ride onto a box of 100 by 100. Flat rides stay flat instead of filling the height. */
export const scaleOf = (samples: readonly ElevationSample[], { from, to }: Stretch): Scale => {
  const heights = samples.map(({ elevation }) => elevation);
  const min = Math.min(...heights);
  const span = Math.max(Math.max(...heights) - min, 60);
  return {
    x: (at) => ((at - from) / Math.max(1, to - from)) * 100,
    y: (elevation) => BOTTOM - ((elevation - min) / span) * (BOTTOM - TOP),
  };
};
