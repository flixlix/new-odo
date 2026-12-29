import type { Route, RouteSummary, RouteUpdate } from '@odo/contract';
import { route } from '@odo/db';
import type { Database, RouteBody } from '@odo/db';
import { and, count, desc, eq, gt, isNull, lt, or } from 'drizzle-orm';

import { RequestError } from './request-error.ts';

type Row = typeof route.$inferSelect;
export type StoredRoute = { readonly route: Route; readonly shade: number };

const DAY = 86_400_000;
const GENERATED_PER_HOUR = 60;

const toStored = (row: Row): StoredRoute => {
  const { shade, ...body } = row.body;
  return {
    route: {
      ...body,
      createdAt: row.createdAt.toISOString(),
      id: row.id,
      name: row.name,
      profileId: row.profileId,
      ridden: row.ridden,
      saved: row.saved,
      shareId: row.shareId,
      startTime: row.startTime.toISOString(),
    },
    shade,
  };
};

const toSummary = ({ route: full }: StoredRoute): RouteSummary => ({
  ascent: full.ascent,
  averageSpeed: full.averageSpeed,
  color: full.color,
  createdAt: full.createdAt,
  descent: full.descent,
  difficulty: full.difficulty,
  distance: full.distance,
  duration: full.duration,
  id: full.id,
  maxElevation: full.maxElevation,
  minElevation: full.minElevation,
  name: full.name,
  profileId: full.profileId,
  profileName: full.profileName,
  ridden: full.ridden,
  saved: full.saved,
  sparkline: full.sparkline,
  startTime: full.startTime,
});

const own = (userId: string, id: string): ReturnType<typeof and> =>
  and(eq(route.id, id), eq(route.userId, userId));

const missing = (): RequestError => new RequestError('not_found', 'This route no longer exists.');

const only = (rows: readonly Row[]): StoredRoute => {
  const [row] = rows;
  if (row === undefined) {
    throw missing();
  }
  return toStored(row);
};

export const findRoute = async (database: Database, userId: string, id: string): Promise<StoredRoute> =>
  only(await database.select().from(route).where(own(userId, id)));

export const findShared = async (database: Database, shareId: string): Promise<StoredRoute> =>
  only(await database.select().from(route).where(eq(route.shareId, shareId)));

/** Saved and ridden routes, newest first. */
export const listRoutes = async (database: Database, userId: string): Promise<RouteSummary[]> => {
  const rows = await database
    .select()
    .from(route)
    .where(and(eq(route.userId, userId), or(eq(route.saved, true), eq(route.ridden, true))))
    .orderBy(desc(route.createdAt))
    .limit(100);
  return rows.map((row) => toSummary(toStored(row)));
};

export const findSuggested = async (
  database: Database,
  userId: string,
  key: string,
): Promise<{ readonly latest: StoredRoute | null; readonly made: number }> => {
  const mine = and(eq(route.userId, userId), eq(route.suggestedFor, key));
  const [row] = await database.select().from(route).where(mine).orderBy(desc(route.createdAt)).limit(1);
  const [made] = await database.select({ value: count() }).from(route).where(mine);
  return { latest: row === undefined ? null : toStored(row), made: made?.value ?? 0 };
};

/** What the latest rides of somebody are called, so that the next one gets another name. */
export const recentNames = async (database: Database, userId: string): Promise<string[]> => {
  const rows = await database
    .select({ name: route.name })
    .from(route)
    .where(eq(route.userId, userId))
    .orderBy(desc(route.createdAt))
    .limit(12);
  return [...new Set(rows.map(({ name }) => name))];
};

export type NewRoute = {
  readonly userId: string;
  readonly profileId: string | null;
  readonly name: string;
  readonly startTime: string;
  readonly suggestedFor: string | null;
  readonly saved?: boolean;
  readonly body: RouteBody;
};

export const storeRoute = async (database: Database, input: NewRoute, now: number): Promise<StoredRoute> => {
  // Suggestions nobody kept are not worth keeping either.
  await database
    .delete(route)
    .where(
      and(
        eq(route.userId, input.userId),
        eq(route.saved, false),
        eq(route.ridden, false),
        isNull(route.shareId),
        lt(route.createdAt, new Date(now - 14 * DAY)),
      ),
    );
  return only(
    await database
      .insert(route)
      .values({ ...input, createdAt: new Date(now), startTime: new Date(input.startTime) })
      .returning(),
  );
};

export const updateRoute = async (
  database: Database,
  userId: string,
  id: string,
  { name, saved, startTime }: RouteUpdate,
): Promise<StoredRoute> => {
  const set = {
    ...(name === undefined ? {} : { name }),
    ...(saved === undefined ? {} : { saved }),
    ...(startTime === undefined ? {} : { startTime: new Date(startTime) }),
  };
  if (Object.keys(set).length === 0) {
    return findRoute(database, userId, id);
  }
  return only(await database.update(route).set(set).where(own(userId, id)).returning());
};

/** Puts another version of a drawn route in its place, so that a link to it keeps working. */
export const redrawRoute = async (
  database: Database,
  id: string,
  { body, name, startTime, userId }: Pick<NewRoute, 'body' | 'name' | 'startTime' | 'userId'>,
): Promise<StoredRoute> =>
  only(
    await database
      .update(route)
      .set({ body, name, startTime: new Date(startTime) })
      .where(own(userId, id))
      .returning(),
  );

export const shareRoute = async (database: Database, userId: string, id: string): Promise<string> => {
  const { route: found } = await findRoute(database, userId, id);
  if (found.shareId !== null) {
    return found.shareId;
  }
  const shareId = crypto.randomUUID().replaceAll('-', '').slice(0, 20);
  await database.update(route).set({ shareId }).where(own(userId, id));
  return shareId;
};

export const deleteRoute = async (database: Database, userId: string, id: string): Promise<void> => {
  await database.delete(route).where(own(userId, id));
};

/** Public routing servers are shared, so one account cannot keep them busy. */
export const checkAllowance = async (database: Database, userId: string, now: number): Promise<void> => {
  const [made] = await database
    .select({ value: count() })
    .from(route)
    .where(and(eq(route.userId, userId), gt(route.createdAt, new Date(now - 3_600_000))));
  if ((made?.value ?? 0) >= GENERATED_PER_HOUR) {
    throw new RequestError('too_many', 'That was a lot of routes. Take a breath and try again in an hour.');
  }
};
