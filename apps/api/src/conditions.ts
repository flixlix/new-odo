import type { Conditions, Rider } from '@odo/contract';
import { hazard } from '@odo/db';
import {
  bounds,
  buildForecast,
  nearestOnTrack,
  prepareFor,
  riderModel,
  sectionConditions,
  warningsFor,
} from '@odo/engine';
import type { RouteHazard } from '@odo/engine';
import { and, between, gt } from 'drizzle-orm';

import type { Dependencies } from './context.ts';
import { orElse } from './or-else.ts';
import type { StoredRoute } from './route-store.ts';

/** How long a rider's report stays believable. */
const REPORT_DAYS = 14;

const reportedAlong = async (
  { database, now }: Dependencies,
  { route }: StoredRoute,
): Promise<RouteHazard[]> => {
  const [west, south, east, north] = bounds(route.track);
  const rows = await database
    .select()
    .from(hazard)
    .where(
      and(
        between(hazard.lat, south - 0.001, north + 0.001),
        between(hazard.lon, west - 0.001, east + 0.001),
        gt(hazard.createdAt, new Date(now() - REPORT_DAYS * 86_400_000)),
      ),
    )
    .limit(200);
  return rows.flatMap((row) => {
    const near = nearestOnTrack(route.track, row);
    return near.offset > 60
      ? []
      : [
          {
            from: Math.max(0, near.at - 100),
            kind: row.kind,
            note: row.note,
            to: Math.min(route.distance, near.at + 100),
          },
        ];
  });
};

/** Weather, wind, packing list and warnings for a route at a start time. */
export const conditionsFor = async (
  dependencies: Dependencies,
  stored: StoredRoute,
  rider: Pick<Rider, 'level' | 'bike' | 'calibration'>,
  startTime: string,
): Promise<Conditions> => {
  const { route, shade } = stored;
  const { services } = dependencies;
  const moving = { distance: route.distance, duration: route.duration, start: Date.parse(startTime) };
  const [weather, reported, construction] = await Promise.all([
    orElse(services.weather(route.track, moving), null),
    reportedAlong(dependencies, stored),
    orElse(services.map.findConstruction(route.id, route.track), []),
  ]);
  const stations = weather?.stations ?? [];
  // Without a forecast there is no time zone either, so take the one the sun would give.
  const offset = weather?.offsetSeconds ?? Math.round(route.start.lon / 15) * 3600;
  return {
    forecast: buildForecast(route.track, stations, moving),
    prepare: prepareFor(riderModel(rider, route.wishes.bike), stations, moving, route.ascent),
    sections: route.sections.map((section) => sectionConditions(section, stations, moving, offset)),
    startTime,
    warnings: warningsFor({
      hazards: [...reported, ...construction],
      moving,
      shade,
      stations,
      terrain: route.terrain,
    }),
  };
};
