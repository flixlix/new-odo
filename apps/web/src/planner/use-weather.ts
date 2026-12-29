import type { Conditions } from '@odo/contract';
import {
  clockOf,
  departuresOf,
  describeConditions,
  hardship,
  outlookFor,
  reversedOutlook,
} from '@odo/engine';
import type { Departure, Moving, RideOutlook, RiderModel, WeatherStation } from '@odo/engine';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { cellsOf, cellsQuery, weatherFrom, weatherSpots } from './forecast.ts';
import type { Drawn } from './use-drawing.ts';

export type RideWeather = {
  readonly conditions: Conditions | undefined;
  readonly problem: Error | null;
  readonly retry: () => void;
  readonly moving: Moving;
  readonly stations: readonly WeatherStation[];
  readonly outlook: RideOutlook | null;
  /** The same ride the other way round. */
  readonly reversed: RideOutlook | null;
  /** How much better that would be, in minutes. */
  readonly turning: number;
  /** The same ride at every other hour of the day. */
  readonly departures: readonly Departure[];
};

const HOUR = 3_600_000;
/** Hours on the clock between which people set off. */
const DAY = { from: 5, to: 21 };

const hoursOfDay = (date: string): { readonly from: number; readonly hours: number } => {
  const day = new Date(`${date}T12:00`);
  const first = new Date(day.getFullYear(), day.getMonth(), day.getDate(), DAY.from).getTime();
  const last = first + (DAY.to - DAY.from) * HOUR;
  const from = Math.max(first, Math.floor(Date.now() / HOUR) * HOUR);
  return { from, hours: Math.max(0, Math.round((last - from) / HOUR) + 1) };
};

/** What the weather means for this line, at this time, this way round. */
export const useWeather = (drawn: Drawn | null, startTime: string, rider: RiderModel): RideWeather | null => {
  const track = drawn?.route.track;
  const spots = useMemo(() => (track === undefined ? [] : weatherSpots(track)), [track]);
  const { data, error, isFetching, refetch } = useQuery({
    ...cellsQuery(cellsOf(spots)),
    placeholderData: keepPreviousData,
  });
  const pace = useMemo((): Omit<Moving, 'start'> | null => {
    if (drawn === null) {
      return null;
    }
    const { distance, duration, terrain, track: line } = drawn.route;
    return { clock: clockOf(line, terrain, rider, duration), distance, duration };
  }, [drawn, rider]);
  const weather = useMemo(() => (data === undefined ? null : weatherFrom(spots, data)), [data, spots]);
  const about = useMemo(() => {
    if (drawn === null || pace === null) {
      return null;
    }
    const { route, shade } = drawn;
    const stations = weather?.stations ?? [];
    const moving = { ...pace, start: Date.parse(startTime) };
    const outlook = outlookFor(route.track, stations, moving);
    const reversed = reversedOutlook(route.track, stations, moving);
    return {
      conditions:
        weather === null
          ? undefined
          : describeConditions({ hazards: [], moving, rider, route, shade, startTime, weather }),
      moving,
      outlook,
      reversed,
      stations,
      turning: outlook === null || reversed === null ? 0 : hardship(outlook) - hardship(reversed),
    };
  }, [drawn, pace, weather, startTime, rider]);
  // Another hour of the same day changes nothing about the others.
  const day = startTime.slice(0, 10);
  const departures = useMemo(
    () =>
      track === undefined || pace === null || weather === null
        ? []
        : departuresOf(track, weather.stations, { ...pace, start: 0 }, hoursOfDay(day)),
    [track, pace, weather, day],
  );
  return about === null
    ? null
    : {
        ...about,
        departures,
        problem: isFetching ? null : error,
        retry: () => {
          void refetch();
        },
      };
};
