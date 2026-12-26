import type { Onboarding, Rider, RiderUpdate, RouteProfile, RouteProfileInput } from '@odo/contract';
import { rider, routeProfile, user } from '@odo/db';
import type { Database } from '@odo/db';
import { UNCALIBRATED, defaultProfiles } from '@odo/engine';
import { and, asc, eq, max } from 'drizzle-orm';

import type { Session } from './auth.ts';
import { RequestError } from './request-error.ts';

const FRESH = {
  averageSpeed: null,
  avoid: [],
  bike: 'gravel',
  calibration: UNCALIBRATED,
  home: null,
  level: 'intermediate',
  onboarded: false,
  priorities: [],
  usualMinutes: 120,
} satisfies Omit<typeof rider.$inferInsert, 'userId'>;

const withoutOwner = <Row extends { userId: string }>(row: Row): Omit<Row, 'userId'> => {
  const { userId, ...rest } = row;
  return userId === '' ? row : rest;
};

export const findRider = async (database: Database, session: Session): Promise<Rider> => {
  const [known] = await database.select().from(rider).where(eq(rider.userId, session.userId));
  const row = known ?? { ...FRESH, userId: session.userId };
  return { ...withoutOwner(row), email: session.email, id: session.userId, name: session.name };
};

export const updateRider = async (
  database: Database,
  session: Session,
  { name, ...changes }: RiderUpdate,
): Promise<Rider> => {
  if (name !== undefined) {
    await database.update(user).set({ name, updatedAt: new Date() }).where(eq(user.id, session.userId));
  }
  if (Object.keys(changes).length > 0) {
    // What the rider says about their speed replaces what odo had learned about it so far.
    const { calibration } = await findRider(database, session);
    const learned =
      typeof changes.averageSpeed === 'number' ? { calibration: { ...calibration, speed: 1 } } : {};
    await database
      .insert(rider)
      .values({
        ...FRESH,
        averageSpeed: changes.averageSpeed ?? null,
        avoid: changes.avoid ?? FRESH.avoid,
        bike: changes.bike ?? FRESH.bike,
        home: changes.home ?? null,
        level: changes.level ?? FRESH.level,
        priorities: changes.priorities ?? FRESH.priorities,
        userId: session.userId,
        usualMinutes: changes.usualMinutes ?? FRESH.usualMinutes,
      })
      .onConflictDoUpdate({ set: { ...changes, ...learned }, target: rider.userId });
  }
  return findRider(database, { ...session, name: name ?? session.name });
};

export const listProfiles = async (database: Database, userId: string): Promise<RouteProfile[]> => {
  const rows = await database
    .select()
    .from(routeProfile)
    .where(eq(routeProfile.userId, userId))
    .orderBy(asc(routeProfile.position), asc(routeProfile.id));
  return rows.map(withoutOwner);
};

/** Stores the answers and, the first time, the four profiles odo starts everyone with. */
export const onboard = async (database: Database, session: Session, answers: Onboarding): Promise<Rider> =>
  database.transaction(async (transaction) => {
    const set = { ...answers, onboarded: true };
    await transaction
      .insert(rider)
      .values({ ...FRESH, ...set, userId: session.userId })
      .onConflictDoUpdate({ set, target: rider.userId });
    const existing = await transaction
      .select({ id: routeProfile.id })
      .from(routeProfile)
      .where(eq(routeProfile.userId, session.userId))
      .limit(1);
    if (existing.length === 0) {
      await transaction.insert(routeProfile).values(
        defaultProfiles(answers).map((profile, position) => ({
          ...profile,
          position,
          userId: session.userId,
        })),
      );
    }
    return findRider(transaction, session);
  });

export const createProfile = async (
  database: Database,
  userId: string,
  input: RouteProfileInput,
): Promise<RouteProfile> => {
  const [last] = await database
    .select({ position: max(routeProfile.position) })
    .from(routeProfile)
    .where(eq(routeProfile.userId, userId));
  const position = (last?.position ?? -1) + 1;
  if (position >= 30) {
    throw new RequestError('invalid', 'That is a lot of profiles. Delete one before adding another.');
  }
  const [row] = await database
    .insert(routeProfile)
    .values({ ...input, position, userId })
    .returning();
  if (row === undefined) {
    throw new Error('The profile was not stored');
  }
  return withoutOwner(row);
};

const ownProfile = (userId: string, id: string): ReturnType<typeof and> =>
  and(eq(routeProfile.id, id), eq(routeProfile.userId, userId));

const missing = (): RequestError => new RequestError('not_found', 'This profile no longer exists.');

export const findProfile = async (database: Database, userId: string, id: string): Promise<RouteProfile> => {
  const [row] = await database.select().from(routeProfile).where(ownProfile(userId, id));
  if (row === undefined) {
    throw missing();
  }
  return withoutOwner(row);
};

export const updateProfile = async (
  database: Database,
  userId: string,
  id: string,
  input: RouteProfileInput,
): Promise<RouteProfile> => {
  const [row] = await database.update(routeProfile).set(input).where(ownProfile(userId, id)).returning();
  if (row === undefined) {
    throw missing();
  }
  return withoutOwner(row);
};

export const deleteProfile = async (database: Database, userId: string, id: string): Promise<void> => {
  await database.delete(routeProfile).where(ownProfile(userId, id));
};
