import type { JSX } from 'react';

import { SMALLEST_SPAN } from '#web/details/scale.ts';

type HillsProps = {
  readonly heights: readonly number[];
  readonly min: number;
  readonly max: number;
  readonly color: string;
  readonly className?: string;
};

/** Per cent of the height that is ground, so that the flattest ride still shows its colour. */
const GROUND = 26;

/** The heights of a ride as a landscape in the colour of its profile. */
export const Hills = ({ heights, min, max, color, className = '' }: HillsProps): JSX.Element => {
  // Flat rides should look flat, not like a mountain range drawn from ten metres.
  const span = Math.max(max - min, SMALLEST_SPAN);
  const points = heights.map((height, index) => {
    const x = (index / Math.max(1, heights.length - 1)) * 100;
    return `${x.toFixed(2)},${(100 - GROUND - ((height - min) / span) * (98 - GROUND)).toFixed(2)}`;
  });
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={`block w-full ${className}`} aria-hidden>
      <polygon points={`0,101 ${points.join(' ')} 100,101`} fill={color} />
    </svg>
  );
};
