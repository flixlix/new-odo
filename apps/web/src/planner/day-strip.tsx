import type { WindEffect } from '@odo/contract';
import { skyOf, timeAt, weatherAt } from '@odo/engine';
import { colors } from '@odo/map-style';
import { ArrowRight } from 'lucide-react';
import type { JSX } from 'react';

import { effectOf } from '#web/details/lens.ts';
import { SkyIcon } from '#web/details/sky-icon.tsx';
import type { Stretch } from '#web/lib/along.ts';
import { formatClock } from '#web/lib/format.ts';

import type { RideWeather } from './use-weather.ts';

const COLUMNS = 9;
const COLOR = { head: colors.headwind, side: colors.textMuted, tail: colors.tailwind };

const NAME = { head: 'Headwind', side: 'Crosswind', tail: 'Tailwind' };

const closestTo = (effects: readonly WindEffect[], at: number): WindEffect | undefined =>
  effects.toSorted((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0];

/**
 * What the weather is like where the rider will be, on the same axis as the heights below. The arrow is the wind
 * as the rider feels it: to the right it pushes, to the left it is in their face.
 */
export const DayStrip = ({
  weather: { conditions, moving, stations },
  shown: { from, to },
}: {
  readonly weather: RideWeather;
  readonly shown: Stretch;
}): JSX.Element | null => {
  const effects = conditions?.forecast?.windEffect ?? [];
  const columns = Array.from({ length: COLUMNS }, (_, index) => {
    const share = (index + 0.5) / COLUMNS;
    const at = from + (to - from) * share;
    const time = timeAt(moving, at);
    return { at, share, time, weather: weatherAt(stations, at, time) };
  });
  if (columns.every(({ weather }) => weather === undefined)) {
    return null;
  }
  return (
    <ul className="numbers relative h-11 text-[0.8125rem]" aria-label="Weather along the ride">
      {columns.map(({ at, share, time, weather }) => {
        const wind = closestTo(effects, at);
        return weather === undefined ? null : (
          <li
            key={share}
            className="absolute top-0 flex -translate-x-1/2 flex-col items-center gap-0.5 leading-tight whitespace-nowrap"
            style={{ left: `${share * 100}%` }}
          >
            <span className="flex items-center gap-1">
              <SkyIcon sky={skyOf(weather.code)} night={weather.night} className="size-4.5" />
              <span className="font-bold">{Math.round(weather.temperature)}°</span>
              {wind === undefined ? null : (
                <span
                  className="ml-1 flex items-center gap-0.5 font-bold"
                  style={{ color: COLOR[effectOf(wind.effect)] }}
                  title={`${NAME[effectOf(wind.effect)]}, ${Math.round(weather.windSpeed)} km/h, gusts up to ${Math.round(weather.gusts)}. To the right it pushes you, to the left it is in your face.`}
                >
                  <ArrowRight
                    className="size-4"
                    strokeWidth={2.8}
                    style={{ rotate: `${(Math.atan2(wind.cross, wind.effect) * 180) / Math.PI}deg` }}
                    aria-hidden
                  />
                  {Math.round(weather.windSpeed)}
                  <span className="sr-only"> km/h of wind</span>
                </span>
              )}
            </span>
            <span className="text-muted">
              {formatClock(new Date(time).toISOString())}
              {weather.rainChance >= 30 ? (
                <span className="font-bold text-[#2f6ea5]"> {Math.round(weather.rainChance)}% rain</span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
};
