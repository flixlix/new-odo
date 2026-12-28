import { colors } from '@odo/map-style';
import type { JSX } from 'react';

const WIDTH = 1200;
const STEP = 12;

/** Waves of different lengths on top of each other look like land. */
const ridge = (seed: number, height: number, rough: number): string => {
  const points = Array.from({ length: WIDTH / STEP + 1 }, (_, index) => {
    const at = (index * STEP) / WIDTH;
    const wave =
      Math.sin(at * 7 + seed) * 0.5 +
      Math.sin(at * 17 + seed * 2.3) * 0.3 +
      Math.sin(at * 41 + seed * 4.1) * 0.12 * rough;
    return `${index * STEP},${(300 - height - wave * 46).toFixed(1)}`;
  });
  return `0,301 ${points.join(' ')} ${WIDTH},301`;
};

/** The farthest first, and the palest, as in the tiles of the rides. */
const RANGES = [
  { color: colors.primaryTint, points: ridge(1.2, 200, 1) },
  { color: colors.routeLater, points: ridge(3.4, 132, 1.6) },
  { color: colors.primary, points: ridge(0.3, 62, 1) },
];

/** The land that waits outside, as the tiles show it. Only where the form leaves room for it. */
export const Landscape = (): JSX.Element => (
  <svg
    viewBox={`0 0 ${WIDTH} 300`}
    preserveAspectRatio="none"
    className="landscape pointer-events-none fixed inset-x-0 bottom-0 -z-10 hidden h-(--land) w-full [@media(min-height:880px)]:block"
    aria-hidden
  >
    {RANGES.map(({ color, points }) => (
      <polygon key={color} points={points} fill={color} />
    ))}
  </svg>
);
