import type { Conditions, Route } from '@odo/contract';

import { prepareFor, warningsFor } from './advice.ts';
import type { RouteHazard } from './advice.ts';
import type { RiderModel } from './effort.ts';
import { buildForecast, sectionConditions } from './weather.ts';
import type { Moving, Weather } from './weather.ts';

export type ConditionsInput = {
  readonly route: Pick<Route, 'ascent' | 'sections' | 'start' | 'terrain' | 'track'>;
  readonly shade: number;
  readonly rider: RiderModel;
  readonly weather: Weather | null;
  readonly moving: Moving;
  readonly hazards: readonly RouteHazard[];
  readonly startTime: string;
};

/** Weather, wind, packing list and warnings for a route at a start time. */
export const describeConditions = ({
  route,
  shade,
  rider,
  weather,
  moving,
  hazards,
  startTime,
}: ConditionsInput): Conditions => {
  const stations = weather?.stations ?? [];
  // Without a forecast there is no time zone either, so take the one the sun would give.
  const offset = weather?.offsetSeconds ?? Math.round(route.start.lon / 15) * 3600;
  return {
    forecast: buildForecast(route.track, stations, moving),
    prepare: prepareFor(rider, stations, moving, route.ascent),
    sections: route.sections.map((section) => sectionConditions(section, stations, moving, offset)),
    startTime,
    warnings: warningsFor({ hazards, moving, shade, stations, terrain: route.terrain }),
  };
};
