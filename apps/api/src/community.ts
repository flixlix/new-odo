import type { FeedbackInput, HazardInput, Photo, PhotoInput, Rider, Route } from '@odo/contract';
import { feedback, hazard, photo, rider as riderTable, route as routeTable } from '@odo/db';
import type { Database } from '@odo/db';
import { bounds, learnFrom, nearestOnTrack, unpavedShare } from '@odo/engine';
import { and, between, desc, eq } from 'drizzle-orm';

import type { Session } from './auth.ts';
import type { Dependencies } from './context.ts';
import { orElse } from './or-else.ts';
import { RequestError } from './request-error.ts';
import { findRider, updateRider } from './riders.ts';
import { findRoute } from './route-store.ts';

const PHOTO_LIMIT = 1_500_000;

/** Riders' own photos first, then freely licensed ones from Wikimedia Commons. */
export const photosAlong = async (
  { database, services }: Dependencies,
  route: Pick<Route, 'sections' | 'track'>,
): Promise<Photo[]> => {
  const [west, south, east, north] = bounds(route.track);
  const [rows, open] = await Promise.all([
    database
      .select({ id: photo.id, lat: photo.lat, lon: photo.lon })
      .from(photo)
      .where(
        and(between(photo.lat, south - 0.002, north + 0.002), between(photo.lon, west - 0.002, east + 0.002)),
      )
      .orderBy(desc(photo.createdAt))
      .limit(200),
    orElse(services.photos(route), []),
  ]);
  const taken = rows.flatMap((row): Photo[] => {
    const near = nearestOnTrack(route.track, row);
    return near.offset > 150
      ? []
      : [
          {
            at: near.at,
            credit: 'An odo rider',
            creditUrl: null,
            id: row.id,
            source: 'rider',
            url: `/api/photos/${row.id}`,
          },
        ];
  });
  return [...taken.slice(0, 40), ...open];
};

export const addPhoto = async (
  database: Database,
  userId: string,
  { data, mime, lat, lon }: PhotoInput,
): Promise<string> => {
  const bytes = Buffer.from(data, 'base64');
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const isWebp = bytes.subarray(8, 12).toString('latin1') === 'WEBP';
  if (bytes.length > PHOTO_LIMIT || !(mime === 'image/jpeg' ? isJpeg : isWebp)) {
    throw new RequestError('invalid', 'odo takes JPEG and WebP photos of up to 1.5 MB.');
  }
  const [row] = await database
    .insert(photo)
    .values({ data: bytes, lat, lon, mime, userId })
    .returning({ id: photo.id });
  if (row === undefined) {
    throw new Error('The photo was not stored');
  }
  return row.id;
};

export const findPhoto = async (
  database: Database,
  id: string,
): Promise<{ readonly data: Uint8Array<ArrayBuffer>; readonly mime: string }> => {
  const [row] = await database
    .select({ data: photo.data, mime: photo.mime })
    .from(photo)
    .where(eq(photo.id, id));
  if (row === undefined) {
    throw new RequestError('not_found', 'This photo no longer exists.');
  }
  return { data: Uint8Array.from(row.data), mime: row.mime };
};

export const reportHazard = async (database: Database, userId: string, input: HazardInput): Promise<void> => {
  await database.insert(hazard).values({ ...input, userId });
};

/** Stores what the rider thought of a ride and lets the next suggestions learn from it, once per route. */
export const giveFeedback = async (
  database: Database,
  session: Session,
  input: FeedbackInput,
): Promise<Rider> => {
  const { route } = await findRoute(database, session.userId, input.routeId);
  return database.transaction(async (transaction) => {
    const added = await transaction
      .insert(feedback)
      .values({ ...input, userId: session.userId })
      .onConflictDoNothing({ target: feedback.routeId })
      .returning({ id: feedback.id });
    if (added.length > 0) {
      const rider = await updateRider(transaction, session, {});
      const calibration = learnFrom(rider.calibration, input, {
        duration: route.duration,
        unpavedShare: unpavedShare(route),
      });
      await transaction.update(riderTable).set({ calibration }).where(eq(riderTable.userId, session.userId));
      await transaction.update(routeTable).set({ ridden: true }).where(eq(routeTable.id, input.routeId));
    }
    return findRider(transaction, session);
  });
};
