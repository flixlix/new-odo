import { ForecastAnswer, forecastSearch, forecastsFrom } from '@odo/contract';
import type { LocalForecast, TrackPoint } from '@odo/contract';
import { pointAt, trackLength } from '@odo/engine';
import type { Weather } from '@odo/engine';
import { queryOptions } from '@tanstack/react-query';

import { ApiFailureError } from '#web/lib/api.ts';

const OPEN_METEO = 'https://api.open-meteo.com';
const DAY = 86_400_000;
/** Open-Meteo looks sixteen days ahead, and the last two are guesses. */
export const FORECAST_DAYS = 14;

/** Places ten kilometres apart have the same weather, so that moving a point does not ask for it again. */
const cellOf = ([lon, lat]: TrackPoint): string => `${lat.toFixed(1)},${lon.toFixed(1)}`;

type Spot = { readonly at: number; readonly cell: string };

export const weatherSpots = (track: readonly TrackPoint[]): Spot[] => {
  const length = trackLength(track);
  const count = Math.max(2, Math.min(8, Math.round(length / 12_000) + 1));
  return Array.from({ length: count }, (_, index) => {
    const at = (length * index) / (count - 1);
    return { at, cell: cellOf(pointAt(track, at)) };
  });
};

export type Cells = {
  readonly offsetSeconds: number;
  readonly forecasts: ReadonlyMap<string, LocalForecast>;
};

/** Two weeks at once, so that another day or hour is there the moment it is chosen. */
const loadCells = async (cells: readonly string[], signal: AbortSignal): Promise<Cells> => {
  const places = cells.map((cell) => {
    const [lat = '0', lon = '0'] = cell.split(',');
    return { lat, lon };
  });
  const now = Date.now();
  const url = forecastSearch(OPEN_METEO, places, { from: now, to: now + FORECAST_DAYS * DAY });
  const response = await fetch(url, { credentials: 'omit', signal }).catch(() => null);
  const answer = ForecastAnswer.safeParse(
    response?.ok === true ? await response.json().catch(() => null) : null,
  );
  if (!answer.success) {
    throw new ApiFailureError('upstream', 'The weather service is not answering.');
  }
  const forecasts = forecastsFrom(answer.data);
  return {
    forecasts: new Map(
      cells.flatMap((cell, index) => {
        const forecast = forecasts[index];
        return forecast === undefined ? [] : [[cell, forecast] as const];
      }),
    ),
    offsetSeconds: answer.data[0]?.utc_offset_seconds ?? 0,
  };
};

// Query options keep their full type only when it is inferred.
// oxlint-disable-next-line typescript/explicit-function-return-type, typescript/explicit-module-boundary-types
export const cellsQuery = (cells: readonly string[]) =>
  queryOptions({
    enabled: cells.length > 0,
    queryFn: async ({ signal }) => loadCells(cells, signal),
    queryKey: ['planner', 'weather', cells],
    staleTime: 30 * 60_000,
  });

export const cellsOf = (spots: readonly Spot[]): string[] =>
  [...new Set(spots.map(({ cell }) => cell))].toSorted();

export const weatherFrom = (spots: readonly Spot[], { forecasts, offsetSeconds }: Cells): Weather => ({
  offsetSeconds,
  stations: spots.flatMap(({ at, cell }) => {
    const forecast = forecasts.get(cell);
    return forecast === undefined ? [] : [{ at, ...forecast }];
  }),
});
