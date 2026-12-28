import type { Conditions, WeatherTile } from '@odo/contract';
import { Sunrise, Sunset } from 'lucide-react';
import type { JSX } from 'react';

import { formatClock, formatHour } from '#web/lib/format.ts';

import { Part } from './part.tsx';
import { SkyIcon } from './sky-icon.tsx';

const Tile = ({ tile }: { readonly tile: WeatherTile }): JSX.Element => {
  const frame = 'flex w-15 shrink-0 grow snap-start flex-col items-center justify-between gap-2';
  if (tile.type === 'hour') {
    return (
      <li className={frame}>
        <SkyIcon sky={tile.sky} night={tile.night} />
        <span className="numbers text-[1.0625rem] font-bold">{Math.round(tile.temperature)}°</span>
        <span className="numbers text-[0.8125rem] text-muted">{formatHour(tile.time)}</span>
      </li>
    );
  }
  const Icon = tile.type === 'sunset' ? Sunset : Sunrise;
  return (
    <li className={frame}>
      <Icon className="size-7 text-[#e98427]" aria-hidden />
      <span className="text-[0.8125rem]">{tile.type === 'sunset' ? 'Sunset' : 'Sunrise'}</span>
      <span className="numbers text-[0.8125rem] text-muted">{formatClock(tile.time)}</span>
    </li>
  );
};

export const Weather = ({ conditions }: { readonly conditions: Conditions }): JSX.Element => (
  <Part
    title="Weather"
    text={
      conditions.forecast?.weatherText ??
      'There is no forecast for this start time yet. Look again closer to the day.'
    }
  >
    {conditions.forecast === null ? null : (
      <ul className="strip">
        {conditions.forecast.tiles.map((tile) => (
          <Tile key={`${tile.type}-${tile.time}`} tile={tile} />
        ))}
      </ul>
    )}
  </Part>
);
