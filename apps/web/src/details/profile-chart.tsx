import type { Climb } from '@odo/contract';
import type { ElevationSample } from '@odo/engine';
import { colors } from '@odo/map-style';
import type { JSX } from 'react';

import type { Stretch } from '#web/lib/along.ts';
import { formatMetres } from '#web/lib/format.ts';

import { STEEPNESS_COLOR } from './look.ts';
import { scaleOf } from './scale.ts';
import type { Scale } from './scale.ts';

const outline = (samples: readonly ElevationSample[], { x, y }: Scale): string =>
  samples.map(({ at, elevation }) => `${x(at).toFixed(2)},${y(elevation).toFixed(2)}`).join(' ');

const area = (samples: readonly ElevationSample[], { from, to }: Stretch, scale: Scale): string => {
  const inside = samples.filter(({ at }) => at >= from && at <= to);
  const first = inside[0]?.at ?? from;
  const last = inside.at(-1)?.at ?? to;
  return `${scale.x(first)},100 ${outline(inside, scale)} ${scale.x(last)},100`;
};

/** Height over distance. Every climb shows how steep it is, without having to be opened. */
export const ProfileChart = ({
  samples,
  climbs,
  shown,
  lit = null,
}: {
  readonly samples: readonly ElevationSample[];
  readonly climbs: readonly Climb[];
  readonly shown: Stretch;
  /** The part to point out. The rest fades. */
  readonly lit?: Stretch | null;
}): JSX.Element => {
  const scale = scaleOf(samples, shown);
  const heights = samples.map(({ elevation }) => elevation);
  const pieces = climbs
    .flatMap((climb) => climb.pieces)
    .filter((piece) => piece.to > shown.from && piece.from < shown.to);
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 size-full"
      role="img"
      aria-label={`Elevation between ${formatMetres(Math.min(...heights))} and ${formatMetres(Math.max(...heights))}`}
    >
      <polygon points={area(samples, shown, scale)} fill={colors.primaryTint} opacity="0.7" />
      {pieces.map((piece) => (
        <polygon
          key={piece.from}
          points={area(samples, piece, scale)}
          fill={STEEPNESS_COLOR[piece.steepness]}
        />
      ))}
      <polyline
        points={outline(samples, scale)}
        fill="none"
        stroke={colors.text}
        strokeWidth="2"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      {lit === null ? null : (
        <g fill={colors.background} opacity="0.72">
          <rect x="0" y="0" width={Math.max(0, scale.x(lit.from))} height="100" />
          <rect x={scale.x(lit.to)} y="0" width={Math.max(0, 100 - scale.x(lit.to))} height="100" />
        </g>
      )}
    </svg>
  );
};
