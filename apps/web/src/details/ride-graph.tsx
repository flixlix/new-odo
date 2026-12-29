import type { Climb, WindEffect } from '@odo/contract';
import type { ElevationSample } from '@odo/engine';
import { useMemo } from 'react';
import type { JSX } from 'react';

import { elevationAt, ticksBetween } from '#web/lib/along.ts';
import type { Stretch } from '#web/lib/along.ts';
import { formatEnd } from '#web/lib/format.ts';

import { Band, WindBars } from './band.tsx';
import type { Lens } from './lens.ts';
import { ProfileChart } from './profile-chart.tsx';
import type { Area } from './profile-chart.tsx';
import { scaleOf } from './scale.ts';
import { Scrubber } from './scrubber.tsx';
import { NOTABLE, topsOf } from './tops.ts';

type RideGraphProps = {
  readonly samples: readonly ElevationSample[];
  readonly shown: Stretch;
  /** The topic of the colours, or none in the preview. */
  readonly lens: Lens | null;
  readonly areas: readonly Area[];
  readonly climbs: readonly Climb[];
  readonly wind: readonly WindEffect[];
  /** Whether there is room for more numbers. */
  readonly wide: boolean;
  readonly cursor: number | null;
  readonly playing: boolean;
  readonly onCursor: (at: number | null) => void;
  readonly onTouch: () => void;
  readonly className: string;
};

/** The colour under the line where there is nothing to say, on a ride of climbs and on any other. */
const GROUND = '#DDEFE6';
const QUIET = '#E6EBE5';

/**
 * The heights of the ride. Pointing at it moves a dot along the route on the map. How steep a climb is belongs to its
 * height, so it fills the hill. Everything else goes into a band below, where each kilometre is as wide as the next.
 */
export const RideGraph = ({
  samples,
  shown,
  lens,
  areas,
  climbs,
  wind,
  wide,
  cursor,
  playing,
  onCursor,
  onTouch,
  className,
}: RideGraphProps): JSX.Element => {
  const scale = useMemo(() => scaleOf(samples, shown), [samples, shown]);
  const zoomed = shown.to - shown.from < (samples.at(-1)?.at ?? 0) - 1;
  const tops = useMemo(
    () =>
      lens === 'climbs'
        ? topsOf(climbs, shown, scale, { apart: wide ? 2.5 : 6, least: zoomed ? 0 : NOTABLE })
        : [],
    [lens, climbs, shown, scale, wide, zoomed],
  );
  const marked = cursor !== null && cursor >= shown.from && cursor <= shown.to;
  const solid = lens === 'climbs';
  const ground = solid ? GROUND : QUIET;
  const heights = scale.heights(wide ? 3 : 2);
  const band = { areas, scale, shown };
  return (
    <div className="numbers min-w-0 flex-1 pr-9 text-[0.75rem] leading-none text-muted">
      <Scrubber
        shown={shown}
        cursor={cursor}
        playing={playing}
        onCursor={onCursor}
        onTouch={onTouch}
        className={`${lens === 'wind' ? '[--band:1.5rem] lg:[--band:2.25rem]' : '[--band:0.5rem] lg:[--band:0.625rem]'} ${className}`}
      >
        <div
          className={`absolute inset-x-0 top-0 ${solid ? 'bottom-0' : 'bottom-[calc(var(--band)+0.1875rem)]'}`}
        >
          {heights.map((height, index) => (
            <span
              key={height}
              className="absolute -right-9 left-0 h-px bg-line"
              style={{ top: `${scale.y(height)}%` }}
              aria-hidden
            >
              <span className="absolute right-0 bottom-0.5">
                {height}
                {index === heights.length - 1 ? ' m' : ''}
              </span>
            </span>
          ))}
          <ProfileChart
            samples={samples}
            scale={scale}
            shown={shown}
            ground={ground}
            areas={areas}
            wash={!solid}
          />
          {tops.map(([index, { to }]) => (
            <span
              key={index}
              className="pointer-events-none absolute grid size-4 -translate-x-1/2 -translate-y-[calc(100%+0.1875rem)] place-items-center rounded-full bg-ink text-[0.625rem] font-bold text-white"
              style={{ left: `${scale.x(to)}%`, top: `${scale.y(elevationAt(samples, to))}%` }}
              aria-hidden
            >
              {index + 1}
            </span>
          ))}
          {marked ? (
            <span
              className="pointer-events-none absolute z-1 size-3 -translate-1/2 rounded-full border-2 border-white bg-ink"
              style={{ left: `${scale.x(cursor)}%`, top: `${scale.y(elevationAt(samples, cursor))}%` }}
            />
          ) : null}
        </div>
        {solid ? null : (
          <div
            className="absolute inset-x-0 bottom-0 h-(--band)"
            style={lens === 'wind' ? {} : { background: ground }}
          >
            {lens === 'wind' ? <WindBars {...band} wind={wind} quiet={ground} /> : <Band {...band} />}
          </div>
        )}
        {marked ? (
          <span
            className="pointer-events-none absolute inset-y-0 w-px bg-ink"
            style={{ left: `${scale.x(cursor)}%` }}
          />
        ) : null}
      </Scrubber>
      <div className="relative mt-1.5 h-3" aria-hidden>
        {ticksBetween(shown, wide ? 8 : 4)
          .filter((tick) => scale.x(tick) < (wide ? 95 : 90))
          .map((tick) => (
            <span
              key={tick}
              className={`absolute top-0 ${scale.x(tick) < 2 ? '' : '-translate-x-1/2'}`}
              style={{ left: `${scale.x(tick)}%` }}
            >
              {tick / 1000}
            </span>
          ))}
        <span className="absolute top-0 -right-9">{formatEnd(shown.to)}</span>
      </div>
    </div>
  );
};
