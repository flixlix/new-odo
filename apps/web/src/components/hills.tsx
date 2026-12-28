import type { JSX } from 'react';

import { SMALLEST_SPAN } from '#web/details/scale.ts';

type HillsProps = {
  readonly heights: readonly number[];
  readonly min: number;
  readonly max: number;
  readonly color: string;
  /** Adds a pale ridge behind the ride, where there is room for a view. */
  readonly deep?: boolean;
  readonly className?: string;
};

/** Per cent of the height that is ground, so that the flattest ride still shows its colour. */
const GROUND = 26;
/** Per cent of the height that the ride leaves to the ridge behind it. */
const SKY = 24;

/** The heights of a ride as a landscape in the colour of its profile. */
export const Hills = ({
  heights,
  min,
  max,
  color,
  deep = false,
  className = '',
}: HillsProps): JSX.Element => {
  // Flat rides should look flat, not like a mountain range drawn from ten metres.
  const span = Math.max(max - min, SMALLEST_SPAN);
  const outline = (values: readonly number[], ground: number, top: number): string =>
    `0,101 ${values
      .map((height, index) => {
        const x = (index / Math.max(1, values.length - 1)) * 100;
        return `${x.toFixed(2)},${(100 - ground - ((height - min) / span) * (top - ground)).toFixed(2)}`;
      })
      .join(' ')} 100,101`;
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={`block w-full ${className}`} aria-hidden>
      {deep ? (
        // The same hills seen from the other side, so that the view belongs to the ride.
        <polygon
          points={outline(heights.toReversed(), GROUND + SKY, 98)}
          fill={color}
          fillOpacity={0.22}
          className="ridge ridge-far"
        />
      ) : null}
      <polygon
        points={outline(heights, GROUND, deep ? 98 - SKY : 98)}
        fill={color}
        {...(deep ? { className: 'ridge' } : {})}
      />
    </svg>
  );
};
