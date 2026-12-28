import type { ElevationSample } from '@odo/engine';
import { useMemo } from 'react';
import type { JSX } from 'react';

import { elevationAt, ticksBetween } from '#web/lib/along.ts';
import type { Stretch } from '#web/lib/along.ts';
import { formatEnd, formatMetres } from '#web/lib/format.ts';

import { ProfileChart } from './profile-chart.tsx';
import type { Area } from './profile-chart.tsx';
import { scaleOf } from './scale.ts';
import { Scrubber } from './scrubber.tsx';

type RideGraphProps = {
  readonly samples: readonly ElevationSample[];
  readonly shown: Stretch;
  readonly ground: string;
  readonly areas: readonly Area[];
  readonly ticks: number;
  readonly cursor: number | null;
  readonly playing: boolean;
  readonly onCursor: (at: number | null) => void;
  readonly onTouch: () => void;
  readonly className: string;
};

/** A graph with no more ticks than this is one on a phone, where the end of the axis takes a larger share. */
const NARROW = 4;

const highest = (samples: readonly ElevationSample[]): ElevationSample | undefined => {
  let [peak] = samples;
  for (const sample of samples) {
    if (peak === undefined || sample.elevation > peak.elevation) {
      peak = sample;
    }
  }
  return peak;
};

/** The heights of the ride. Pointing at it moves a dot along the route on the map. */
export const RideGraph = ({
  samples,
  shown,
  ground,
  areas,
  ticks,
  cursor,
  playing,
  onCursor,
  onTouch,
  className,
}: RideGraphProps): JSX.Element => {
  const scale = useMemo(() => scaleOf(samples, shown), [samples, shown]);
  const peak = useMemo(
    () => highest(samples.filter(({ at }) => at >= shown.from && at <= shown.to)),
    [samples, shown],
  );
  const marked = cursor !== null && cursor >= shown.from && cursor <= shown.to;
  return (
    <div className="min-w-0 flex-1">
      <Scrubber
        shown={shown}
        cursor={cursor}
        playing={playing}
        onCursor={onCursor}
        onTouch={onTouch}
        className={className}
      >
        <ProfileChart samples={samples} scale={scale} shown={shown} ground={ground} areas={areas} />
        {marked ? (
          <>
            <span
              className="pointer-events-none absolute inset-y-0 w-px bg-ink"
              style={{ left: `${scale.x(cursor)}%` }}
            />
            <span
              className="pointer-events-none absolute size-3 -translate-1/2 rounded-full border-2 border-white bg-ink"
              style={{ left: `${scale.x(cursor)}%`, top: `${scale.y(elevationAt(samples, cursor))}%` }}
            />
          </>
        ) : null}
        {marked || peak === undefined ? null : (
          <span
            className="numbers pointer-events-none absolute -translate-x-1/2 -translate-y-full pb-1 text-[0.75rem] leading-none whitespace-nowrap text-muted"
            style={{
              left: `${Math.max(7, Math.min(93, scale.x(peak.at)))}%`,
              top: `${scale.y(peak.elevation)}%`,
            }}
          >
            {formatMetres(peak.elevation)}
          </span>
        )}
      </Scrubber>
      <div className="numbers relative mt-1 h-3.5 text-[0.75rem] leading-none text-muted" aria-hidden>
        {ticksBetween(shown, ticks)
          .filter((tick) => scale.x(tick) < (ticks > NARROW ? 86 : 80))
          .map((tick) => (
            <span
              key={tick}
              className={`absolute top-0 ${scale.x(tick) < 2 ? '' : '-translate-x-1/2'}`}
              style={{ left: `${scale.x(tick)}%` }}
            >
              {tick / 1000}
            </span>
          ))}
        <span className="absolute top-0 right-0">{formatEnd(shown.to)}</span>
      </div>
    </div>
  );
};
