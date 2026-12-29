import type { Conditions, WeatherTile } from '@odo/contract';
import { Sunrise, Sunset } from 'lucide-react';
import type { JSX } from 'react';

import { formatClock, formatHour } from '#web/lib/format.ts';

import { Part } from './part.tsx';
import { SkyIcon } from './sky-icon.tsx';

/** Percent from which the chance of rain gets a line of its own, for all hours or for none. */
const WORTH_KNOWING = 30;

const Tile = ({ tile, rainy }: { readonly tile: WeatherTile; readonly rainy: boolean }): JSX.Element => {
  const frame = 'flex w-17 shrink-0 grow snap-start flex-col items-center gap-0.5';
  if (tile.type === 'hour') {
    return (
      <li className={frame}>
        <span className="numbers flex h-7 items-center gap-1 text-[1.0625rem] font-bold">
          <SkyIcon sky={tile.sky} night={tile.night} />
          {Math.round(tile.temperature)}°
        </span>
        {rainy ? (
          <span className="numbers text-[0.8125rem] font-bold text-[#2f6ea5]">
            {Math.round(tile.rainChance)}%<span className="sr-only"> chance of rain</span>
          </span>
        ) : null}
        <span className="numbers text-[0.8125rem] text-muted">{formatHour(tile.time)}</span>
      </li>
    );
  }
  const Icon = tile.type === 'sunset' ? Sunset : Sunrise;
  return (
    <li className={frame}>
      <span className="flex h-7 items-center">
        <Icon className="size-6 text-[#e98427]" aria-hidden />
        <span className="sr-only">{tile.type === 'sunset' ? 'Sunset' : 'Sunrise'}</span>
      </span>
      <span className="numbers text-[0.8125rem] text-muted">{formatClock(tile.time)}</span>
    </li>
  );
};

const isRainy = (tile: WeatherTile): boolean => tile.type === 'hour' && tile.rainChance >= WORTH_KNOWING;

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
          <Tile
            key={`${tile.type}-${tile.time}`}
            tile={tile}
            rainy={conditions.forecast?.tiles.some(isRainy) === true}
          />
        ))}
      </ul>
    )}
  </Part>
);
