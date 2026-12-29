import { stop } from '@odo/db';
import type { Database } from '@odo/db';
import { destination } from '@odo/engine';
import type { StopFinder } from '@odo/engine';
import { and, between, eq, sql } from 'drizzle-orm';

import { UNNAMED } from './unnamed.ts';

/** More than a ride can choose from. Only the centre of a large city has that many cafés. */
const MOST = 2000;

/** Looks for stops in odo's own database. One that has none yet, as on a laptop, asks `otherwise`. */
export const createStopFinder =
  (database: Database, otherwise: StopFinder): StopFinder =>
  async (kind, around, radius) => {
    const [south, north] = [destination(around, 180, radius).lat, destination(around, 0, radius).lat];
    const [west, east] = [destination(around, 270, radius).lon, destination(around, 90, radius).lon];
    const places = await database
      .select({ label: stop.name, lat: stop.lat, lon: stop.lon })
      .from(stop)
      .where(and(eq(stop.kind, kind), between(stop.lat, south, north), between(stop.lon, west, east)))
      // Where there are too many, this keeps some from everywhere, and the same ones every time.
      .orderBy(sql`hashfloat4(${stop.lat}) # hashfloat4(${stop.lon})`)
      .limit(MOST);
    if (places.length === 0) {
      const any = await database.select({ kind: stop.kind }).from(stop).limit(1);
      return any.length === 0 ? otherwise(kind, around, radius) : [];
    }
    return places.map(({ label, lat, lon }) => ({ label: label ?? UNNAMED[kind], lat, lon }));
  };
