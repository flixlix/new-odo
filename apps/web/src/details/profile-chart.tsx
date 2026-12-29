import type { ElevationSample } from '@odo/engine';
import { colors } from '@odo/map-style';
import { useMemo } from 'react';
import type { JSX } from 'react';

import { elevationAt } from '#web/lib/along.ts';
import type { Stretch } from '#web/lib/along.ts';
import { formatMetres } from '#web/lib/format.ts';

import type { Scale } from './scale.ts';

export type Area = Stretch & { readonly color: string };

const pointsOf = (samples: readonly ElevationSample[], { from, to }: Stretch, { x, y }: Scale): string =>
  [
    { at: from, elevation: elevationAt(samples, from) },
    ...samples.filter(({ at }) => at > from && at < to),
    { at: to, elevation: elevationAt(samples, to) },
  ]
    .map(({ at, elevation }) => `${x(at).toFixed(2)},${y(elevation).toFixed(2)}`)
    .join(' ');

/** Height over distance. The area under the line has the colours of the route on the map. */
export const ProfileChart = ({
  samples,
  scale,
  shown,
  ground,
  areas,
  wash,
}: {
  readonly samples: readonly ElevationSample[];
  readonly scale: Scale;
  readonly shown: Stretch;
  /** The colour under the line where there is nothing to say. */
  readonly ground: string;
  readonly areas: readonly Area[];
  /** Pale colours, where a band below the heights carries the full ones. */
  readonly wash: boolean;
}): JSX.Element => {
  const { from, to } = shown;
  const [line, shapes] = useMemo(() => {
    const under = (part: Stretch): string =>
      `${scale.x(part.from).toFixed(2)},100 ${pointsOf(samples, part, scale)} ${scale.x(part.to).toFixed(2)},100`;
    return [
      pointsOf(samples, { from, to }, scale),
      areas
        .filter((area) => area.to > from && area.from < to)
        .map((area) => ({
          color: area.color,
          from: area.from,
          points: under({ from: Math.max(area.from, from), to: Math.min(area.to, to) }),
        })),
    ];
  }, [samples, scale, from, to, areas]);
  const heights = samples.map(({ elevation }) => elevation);
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 size-full"
      role="img"
      aria-label={`Elevation between ${formatMetres(Math.min(...heights))} and ${formatMetres(Math.max(...heights))}`}
    >
      <polygon points={`0,100 ${line} 100,100`} fill={ground} />
      <g fillOpacity={wash ? 0.22 : 1}>
        {shapes.map((shape) => (
          <polygon key={shape.from} points={shape.points} fill={shape.color} />
        ))}
      </g>
      <polyline
        points={line}
        fill="none"
        stroke={colors.text}
        strokeWidth="2"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
};
