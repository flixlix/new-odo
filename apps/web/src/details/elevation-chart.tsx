import type { Climb, Steepness, TrackPoint } from '@odo/contract';
import { sampleElevation, trackLength } from '@odo/engine';
import { colors } from '@odo/map-style';
import { useMemo } from 'react';
import type { JSX, PointerEvent } from 'react';

import { formatMetres } from '#web/lib/format.ts';

const STEEPNESS_COLOR: Readonly<Record<Steepness, string>> = {
  extreme: colors.climbExtreme,
  hard: colors.climbHard,
  light: colors.climbLight,
  medium: colors.climbMedium,
};

type ElevationChartProps = {
  readonly track: readonly TrackPoint[];
  readonly climbs: readonly Climb[];
  /** The climb drawn in its colours. The others stay grey. */
  readonly selected?: number | null;
  /** Shows only this stretch, in metres. */
  readonly from?: number;
  readonly to?: number;
  readonly cursor?: number | null;
  readonly onCursor?: (at: number | null) => void;
  readonly onSelect?: (index: number) => void;
  readonly className?: string;
};

type Sample = { readonly at: number; readonly elevation: number };

/** Kilometre marks at a round distance, about four of them. */
const ticksBetween = (from: number, to: number): number[] => {
  const rough = (to - from) / 4;
  const step =
    [100, 200, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000].find((size) => size >= rough) ?? 100_000;
  const first = Math.ceil(from / step) * step;
  return Array.from({ length: Math.floor((to - first) / step) + 1 }, (_, index) => first + index * step);
};

const TOP = 6;
const BOTTOM = 94;

type Scale = { readonly x: (at: number) => number; readonly y: (elevation: number) => number };

const outline = (samples: readonly Sample[], { x, y }: Scale): string =>
  samples.map(({ at, elevation }) => `${x(at).toFixed(2)},${y(elevation).toFixed(2)}`).join(' ');

const areaBetween = (samples: readonly Sample[], from: number, to: number, scale: Scale): string => {
  const inside = samples.filter(({ at }) => at >= from && at <= to);
  const first = inside[0]?.at ?? from;
  const last = inside.at(-1)?.at ?? to;
  return `${scale.x(first)},100 ${outline(inside, scale)} ${scale.x(last)},100`;
};

type ProfileProps = {
  readonly samples: readonly Sample[];
  readonly climbs: readonly Climb[];
  readonly selected: number | null;
  readonly scale: Scale;
  readonly min: number;
  readonly max: number;
  readonly onSelect: ((index: number) => void) | undefined;
};

const Profile = ({ samples, climbs, selected, scale, min, max, onSelect }: ProfileProps): JSX.Element => (
  <svg
    viewBox="0 0 100 100"
    preserveAspectRatio="none"
    className="absolute inset-0 size-full"
    role="img"
    aria-label={`Elevation between ${formatMetres(min)} and ${formatMetres(max)}`}
  >
    {[TOP, 50, BOTTOM].map((y) => (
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
    {climbs.map((climb, index) =>
      index === selected ? (
        climb.pieces.map((piece) => (
          <polygon
            key={piece.from}
            points={areaBetween(samples, piece.from, piece.to, scale)}
            fill={STEEPNESS_COLOR[piece.steepness]}
          />
        ))
      ) : (
        <polygon
          key={climb.from}
          points={areaBetween(samples, climb.from, climb.to, scale)}
          fill="#dfe4e2"
          className={onSelect === undefined ? '' : 'cursor-pointer'}
          onClick={() => {
            onSelect?.(index);
          }}
        />
      ),
    )}
    <polyline
      points={outline(samples, scale)}
      fill="none"
      stroke={colors.text}
      strokeWidth="2"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
    />
  </svg>
);

/** Height over distance, with the climbs marked. Pointing at it moves a dot along the map. */
export const ElevationChart = ({
  track,
  climbs,
  selected = null,
  from = 0,
  to: end,
  cursor = null,
  onCursor,
  onSelect,
  className = 'h-40',
}: ElevationChartProps): JSX.Element => {
  const to = end ?? trackLength(track);
  const samples = useMemo(
    () => sampleElevation(track, Math.max(25, (to - from) / 220)).filter(({ at }) => at >= from && at <= to),
    [track, from, to],
  );
  const heights = samples.map(({ elevation }) => elevation);
  const min = Math.min(...heights);
  const max = Math.max(...heights);
  const span = Math.max(max - min, 60);
  const scale: Scale = {
    x: (at) => ((at - from) / Math.max(1, to - from)) * 100,
    y: (elevation) => BOTTOM - ((elevation - min) / span) * (BOTTOM - TOP),
  };
  const point = (event: PointerEvent<HTMLDivElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
    onCursor?.(from + share * (to - from));
  };
  const here = cursor === null ? undefined : samples.find(({ at }) => at >= cursor);
  return (
    <div className="flex gap-2">
      <div className="min-w-0 flex-1">
        <div
          className={`relative touch-pan-y ${className}`}
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={() => {
            onCursor?.(null);
          }}
        >
          <Profile
            climbs={climbs}
            max={max}
            min={min}
            onSelect={onSelect}
            samples={samples}
            scale={scale}
            selected={selected}
          />
          {here === undefined ? null : (
            <div
              className="pointer-events-none absolute inset-y-0 w-px bg-primary"
              style={{ left: `${scale.x(here.at)}%` }}
            >
              <span
                className="absolute -left-1.5 size-3 -translate-y-1/2 rounded-full border-2 border-white bg-primary"
                style={{ top: `${scale.y(here.elevation)}%` }}
              />
              <span
                className={`numbers absolute top-0 rounded-md bg-ink px-1.5 py-0.5 text-[11px] whitespace-nowrap text-white ${
                  scale.x(here.at) > 60 ? 'right-2' : 'left-2'
                }`}
              >
                {formatMetres(here.elevation)}
              </span>
            </div>
          )}
        </div>
        <div className="relative mt-1.5 h-4" aria-hidden>
          {ticksBetween(from, to).map((tick) => (
            <span
              key={tick}
              className="numbers absolute -translate-x-1/2 text-[11px] text-muted first:translate-x-0"
              style={{ left: `${scale.x(tick)}%` }}
            >
              {/* Marks can be 200 m apart, so they are not rounded like distances. */}
              {tick / 1000}
            </span>
          ))}
        </div>
      </div>
      <div
        className={`numbers flex w-11 flex-col justify-between text-[11px] text-muted ${className}`}
        aria-hidden
      >
        <span>{formatMetres(max)}</span>
        <span>{formatMetres(min)}</span>
      </div>
    </div>
  );
};
