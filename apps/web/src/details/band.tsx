import type { WindEffect } from '@odo/contract';
import type { JSX } from 'react';

import type { Stretch } from '#web/lib/along.ts';

import type { Area } from './profile-chart.tsx';
import type { Scale } from './scale.ts';

/** Kilometres an hour that fill the band. A stronger wind stretches the scale, a breeze stays small. */
const STRONG = 12;

type BandProps = {
  readonly shown: Stretch;
  readonly scale: Scale;
  readonly areas: readonly Area[];
};

/** What lies along the way, each kilometre as wide as the next, however high the hill above it is. */
export const Band = ({ shown, scale, areas }: BandProps): JSX.Element => (
  <>
    {areas
      .filter(({ from, to }) => to > shown.from && from < shown.to)
      .map(({ color, from, to }) => {
        const left = scale.x(Math.max(from, shown.from));
        return (
          <span
            key={from}
            className="absolute inset-y-0 min-w-0.5 border-r border-white bg-clip-padding"
            style={{
              background: color,
              left: `${left}%`,
              width: `${scale.x(Math.min(to, shown.to)) - left}%`,
            }}
          />
        );
      })}
  </>
);

/** How strong the wind is along the way: up where it pushes, down where it is in the way. */
export const WindBars = ({
  shown,
  scale,
  areas,
  wind,
  quiet,
}: BandProps & { readonly wind: readonly WindEffect[]; readonly quiet: string }): JSX.Element => {
  const most = Math.max(STRONG, ...wind.map(({ effect }) => Math.abs(effect)));
  return (
    <>
      <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
      {wind.slice(0, -1).map(({ at, effect }, index) => {
        const from = Math.max(at, shown.from);
        const to = Math.min(wind[index + 1]?.at ?? at, shown.to);
        if (to <= from) {
          return null;
        }
        const middle = (from + to) / 2;
        const color = areas.find((area) => middle >= area.from && middle < area.to)?.color ?? quiet;
        return (
          <span
            key={at}
            className={`absolute min-h-px ${effect > 0 ? 'bottom-1/2 rounded-t-xs' : 'top-1/2 rounded-b-xs'} border-r border-white bg-clip-padding`}
            style={{
              background: color,
              height: `${(Math.abs(effect) / most) * 50}%`,
              left: `${scale.x(from)}%`,
              width: `${scale.x(to) - scale.x(from)}%`,
            }}
          />
        );
      })}
    </>
  );
};
