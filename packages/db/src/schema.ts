import type {
  Avoidance,
  Bike,
  Calibration,
  FeedbackTag,
  HazardKind,
  Moment,
  Place,
  Priority,
  RideWishes,
  RiderLevel,
  Route,
  Stop,
} from '@odo/contract';
import {
  boolean,
  customType,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const bytes = customType<{ data: Uint8Array; driverData: Uint8Array }>({ dataType: () => 'bytea' });
const moment = (name: string): ReturnType<typeof timestamp> => timestamp(name, { withTimezone: true });
const createdAt = timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

/* Better Auth owns the shape of the next four tables. */

export const user = pgTable('user', {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text(),
  createdAt,
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

const owner = text('user_id')
  .notNull()
  .references(() => user.id, { onDelete: 'cascade' });

export const session = pgTable(
  'session',
  {
    id: text().primaryKey(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    token: text().notNull().unique(),
    createdAt,
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: owner,
  },
  (table) => [index('session_user_idx').on(table.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text().primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: owner,
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: moment('access_token_expires_at'),
    refreshTokenExpiresAt: moment('refresh_token_expires_at'),
    scope: text(),
    password: text(),
    createdAt,
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('account_user_idx').on(table.userId)],
);

export const verification = pgTable(
  'verification',
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt,
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('verification_identifier_idx').on(table.identifier)],
);

/* Odo */

export const rider = pgTable('rider', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  level: text().$type<RiderLevel>().notNull(),
  bike: text().$type<Bike>().notNull(),
  priorities: jsonb().$type<Priority[]>().notNull(),
  avoid: jsonb().$type<Avoidance[]>().notNull(),
  usualMinutes: integer('usual_minutes').notNull(),
  averageSpeed: doublePrecision('average_speed'),
  home: jsonb().$type<Place>(),
  calibration: jsonb().$type<Calibration>().notNull(),
  onboarded: boolean().notNull(),
});

export const routeProfile = pgTable(
  'route_profile',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: owner,
    name: text().notNull(),
    color: text().notNull(),
    position: integer().notNull(),
    moment: jsonb().$type<Moment>(),
    wishes: jsonb().$type<RideWishes>().notNull(),
  },
  (table) => [index('route_profile_user_idx').on(table.userId, table.position)],
);

/** The parts of a route that are only ever read together with it. */
export type RouteBody = Omit<
  Route,
  'id' | 'name' | 'saved' | 'ridden' | 'startTime' | 'createdAt' | 'shareId' | 'profileId'
> & {
  /** Share of the route under trees, 0 to 1. */
  readonly shade: number;
};

export const route = pgTable(
  'route',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: owner,
    profileId: uuid('profile_id').references(() => routeProfile.id, { onDelete: 'set null' }),
    name: text().notNull(),
    saved: boolean().notNull().default(false),
    ridden: boolean().notNull().default(false),
    startTime: timestamp('start_time', { withTimezone: true }).notNull(),
    createdAt,
    shareId: text('share_id'),
    /** Profile, place and day this was suggested for, so opening the app twice shows the same ride. */
    suggestedFor: text('suggested_for'),
    body: jsonb().$type<RouteBody>().notNull(),
  },
  (table) => [
    index('route_user_idx').on(table.userId, table.createdAt),
    index('route_suggested_idx').on(table.userId, table.suggestedFor, table.createdAt),
    uniqueIndex('route_share_idx').on(table.shareId),
  ],
);

export const photo = pgTable(
  'photo',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: owner,
    lat: doublePrecision().notNull(),
    lon: doublePrecision().notNull(),
    mime: text().notNull(),
    data: bytes().notNull(),
    createdAt,
  },
  (table) => [index('photo_place_idx').on(table.lat, table.lon)],
);

export const hazard = pgTable(
  'hazard',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: owner,
    lat: doublePrecision().notNull(),
    lon: doublePrecision().notNull(),
    kind: text().$type<HazardKind>().notNull(),
    note: text().notNull(),
    createdAt,
  },
  (table) => [index('hazard_place_idx').on(table.lat, table.lon)],
);

export const feedback = pgTable(
  'feedback',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: owner,
    routeId: uuid('route_id')
      .notNull()
      .references(() => route.id, { onDelete: 'cascade' }),
    enjoyment: integer().notNull(),
    effort: integer().notNull(),
    minutes: integer(),
    liked: jsonb().$type<FeedbackTag[]>().notNull(),
    disliked: jsonb().$type<FeedbackTag[]>().notNull(),
    note: text().notNull(),
    createdAt,
  },
  (table) => [uniqueIndex('feedback_route_idx').on(table.routeId)],
);

/**
 * Places to stop at from OpenStreetMap, filled by `pnpm stops:load`. There are many of them, so a row holds
 * only what a ride needs, and `real` is exact to about a metre.
 */
export const stop = pgTable(
  'stop',
  {
    kind: text().$type<Exclude<Stop, 'none'>>().notNull(),
    lat: real().notNull(),
    lon: real().notNull(),
    name: text(),
  },
  (table) => [index('stop_place_idx').on(table.kind, table.lat, table.lon)],
);

/** The Ride with GPS account through which rides reach the bike computer of a rider. */
export const computer = pgTable('computer', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  /** Encrypted, because it opens an account that is not odo's. */
  token: text().notNull(),
  automatic: boolean().notNull().default(true),
  createdAt,
});

export const delivery = pgTable('delivery', {
  routeId: uuid('route_id')
    .primaryKey()
    .references(() => route.id, { onDelete: 'cascade' }),
  state: text().$type<'failed' | 'sending' | 'sent'>().notNull(),
  /** What Ride with GPS calls the route, once it has it. */
  remoteId: integer('remote_id'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
});
