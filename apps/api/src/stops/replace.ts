import type { Database } from '@odo/db';
import { sql } from 'drizzle-orm';
import { z } from 'zod';

import type { StopRow } from './read.ts';

const BATCH = 10_000;

export type Change = { readonly added: number; readonly removed: number; readonly total: number };

const Counts = z.object({ rows: z.tuple([z.object({ after: z.number(), before: z.number() })]) });
const Changed = z.object({ rows: z.tuple([z.object({ changed: z.number() })]) });

/**
 * Makes the stops in the database the same as `stops`. Only what differs is written, so the database does not
 * grow with every load, and rides are planned with the old stops until all new ones are in.
 */
export const replaceStops = async (
  database: Database,
  stops: AsyncIterable<StopRow> | Iterable<StopRow>,
): Promise<Change> =>
  database.transaction(async (transaction) => {
    await transaction.execute(
      sql`create temporary table fresh (kind text, lat real, lon real, name text) on commit drop`,
    );
    const add = async (batch: readonly StopRow[]): Promise<void> => {
      await transaction.execute(sql`
        insert into fresh select kind, lat, lon, name from jsonb_to_recordset(${JSON.stringify(batch)}::jsonb)
          as line (kind text, lat real, lon real, name text)`);
    };
    let batch: StopRow[] = [];
    for await (const stop of stops) {
      batch.push(stop);
      if (batch.length === BATCH) {
        await add(batch);
        batch = [];
      }
    }
    await add(batch);
    await transaction.execute(sql`analyze fresh`);
    const {
      rows: [{ after, before }],
    } = Counts.parse(
      await transaction.execute(sql`
        select (select count(*)::int from (select distinct * from fresh) as each) as after,
          (select count(*)::int from stop) as before`),
    );
    if (after === 0 || after < before / 2) {
      throw new Error(`Only ${after} stops to replace ${before}. Is the file complete?`);
    }
    const {
      rows: [{ changed: removed }],
    } = Changed.parse(
      await transaction.execute(sql`
        with gone as (
          delete from stop where not exists (
            select from fresh where fresh.kind = stop.kind and fresh.lat = stop.lat and fresh.lon = stop.lon
              and fresh.name is not distinct from stop.name
          ) returning 1
        ) select count(*)::int as changed from gone`),
    );
    const {
      rows: [{ changed: added }],
    } = Changed.parse(
      await transaction.execute(sql`
        with come as (
          insert into stop (kind, lat, lon, name)
            select kind, lat, lon, name from fresh except select kind, lat, lon, name from stop
            order by kind, lat, lon
          returning 1
        ) select count(*)::int as changed from come`),
    );
    return { added, removed, total: after };
  });
