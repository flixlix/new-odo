import type { JSX } from 'react';

import { SMALLEST_SPAN } from '#web/details/scale.ts';
import { formatMetres } from '#web/lib/format.ts';

type SparklineProps = {
  readonly heights: readonly number[];
  readonly min: number;
  readonly max: number;
  readonly color: string;
};

/** The shape of the ride on a tile, between its highest and lowest point. */
export const Sparkline = ({ heights, min, max, color }: SparklineProps): JSX.Element => {
  // Flat rides should look flat, not like a mountain range drawn from ten metres.
  const span = Math.max(max - min, SMALLEST_SPAN);
  const points = heights.map((height, index) => {
    const x = (index / Math.max(1, heights.length - 1)) * 100;
    return `${x.toFixed(2)},${(36 - ((height - min) / span) * 32).toFixed(2)}`;
  });
  return (
    <div className="flex h-16 gap-2">
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-full min-w-0 flex-1" aria-hidden>
        {[4, 20, 36].map((y) => (
          <line
            key={y}
            x1="0"
            x2="100"
            y1={y}
            y2={y}
            stroke="#d9e1de"
            strokeDasharray="3 3"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <polygon points={`0,40 ${points.join(' ')} 100,40`} fill={color} opacity="0.16" />
        <polyline
          points={points.join(' ')}
          fill="none"
          stroke={color}
          strokeWidth="2.25"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="numbers flex flex-col justify-between text-right text-[11px] text-muted">
        <span>{formatMetres(max)}</span>
        <span>{formatMetres(min)}</span>
      </div>
    </div>
  );
};
