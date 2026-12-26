import type { Conditions, WeatherTile } from '@odo/contract';
import { Sunrise, Sunset } from 'lucide-react';
import type { JSX } from 'react';

import { formatClock } from '#web/lib/format.ts';

import { Part } from './part.tsx';
import { SkyIcon } from './sky-icon.tsx';

const Tile = ({ tile, tinted }: { readonly tile: WeatherTile; readonly tinted: boolean }): JSX.Element => {
  const frame = `flex w-[68px] shrink-0 grow flex-col items-center justify-between gap-2.5 py-4 ${
    tinted ? 'bg-[#eaf5f1]' : 'bg-white'
  }`;
  if (tile.type === 'hour') {
    return (
      <li className={frame}>
        <SkyIcon sky={tile.sky} night={tile.night} />
        <span className="numbers text-[17px]">{Math.round(tile.temperature)}°</span>
        <span className="numbers text-[13px] text-muted">{new Date(tile.time).getHours()} h</span>
      </li>
    );
  }
  const Icon = tile.type === 'sunset' ? Sunset : Sunrise;
  return (
    <li className={frame}>
      <Icon className="size-7 text-[#e98427]" aria-hidden />
      <span className="text-[13px]">{tile.type === 'sunset' ? 'Sunset' : 'Sunrise'}</span>
      <span className="numbers text-[13px] text-muted">{formatClock(tile.time)}</span>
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
      <ul className="no-scrollbar relative flex overflow-x-auto overscroll-x-contain rounded-2xl border border-line">
        {conditions.forecast.tiles.map((tile, index) => (
          <Tile key={`${tile.type}-${tile.time}`} tile={tile} tinted={index % 2 === 0} />
        ))}
      </ul>
    )}
  </Part>
);
