import type {
  GenerateInput,
  LatLon,
  RerouteInput,
  RideWishes,
  Rider,
  RouteProfile,
  SuggestInput,
} from '@odo/contract';
import {
  NoRouteError,
  describeRoute,
  generateLoop,
  generateRejoin,
  generateReturn,
  nearestOnTrack,
  riderModel,
  unpavedShare,
} from '@odo/engine';
import type { RouteEngine, RouteFacts, SearchWatcher, StopFinder } from '@odo/engine';

import type { Session } from './auth.ts';
import type { Dependencies } from './context.ts';
import { orElse } from './or-else.ts';
import { RequestError } from './request-error.ts';
import { findRider } from './riders.ts';
import { checkAllowance, findSuggested, storeRoute, updateRoute } from './route-store.ts';
import type { StoredRoute } from './route-store.ts';
import { createStopFinder } from './stops/find.ts';
import { titleFor } from './titles.ts';

const CUSTOM = { color: '#088559', name: 'Custom ride' } as const;

type Look = { readonly color: string; readonly name: string };
type Order = {
  readonly userId: string;
  readonly start: LatLon;
  readonly startTime: string;
  readonly wishes: RideWishes;
  readonly seed: number;
  readonly watch: SearchWatcher;
};

/** The hour on the rider's clock, which the client sends as part of the offset time. */
const localHour = (time: string): number => Number(time.slice(11, 13));

const NO_RIDE = 'odo found no ride here. Try another start or a shorter distance.';
const NO_WAY = 'odo found no way from here. Ride on for a moment and try again.';

const explain = (error: unknown, nothing = NO_RIDE): never => {
  if (error instanceof NoRouteError) {
    throw error.message.includes('UpstreamError')
      ? new RequestError('upstream', 'The routing service is not answering. Try again in a moment.', {
          cause: error,
        })
      : new RequestError('no_route', nothing, { cause: error });
  }
  if (error instanceof Error && error.name === 'UpstreamError') {
    throw new RequestError('upstream', 'The routing service is not answering. Try again in a moment.', {
      cause: error,
    });
  }
  throw error;
};

/** Raised when the search gets better in a way that rides found earlier should not keep missing. */
const SEARCH = 5;

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/**
 * A ride stays the suggestion until it was ridden or a week has passed, so odo opens without a search.
 * One without the stop that was asked for only stays a day, and an hour if the map service was silent.
 */
const isFresh = ({ route }: StoredRoute, now: number): boolean => {
  const incomplete = route.wishes.stop !== 'none' && route.stops.length === 0;
  const usual = incomplete ? DAY : 7 * DAY;
  const lasts = route.stopUnknown === true ? HOUR : usual;
  return !route.ridden && now - Date.parse(route.createdAt) < lasts;
};

const anySeed = (): number => Math.floor(Math.random() * 1_000_000);

/** Repeatable, so the same profile and place lead to the same ride. */
const seedOf = (text: string): number => {
  let seed = 7;
  for (const letter of text) {
    seed = (seed * 31 + (letter.codePointAt(0) ?? 0)) % 1_000_003;
  }
  return seed;
};

export type Planner = {
  readonly generate: (
    session: Session,
    input: GenerateInput,
    look: Look | null,
    watch: SearchWatcher,
  ) => Promise<StoredRoute>;
  readonly suggest: (
    session: Session,
    profile: RouteProfile,
    input: SuggestInput,
    watch: SearchWatcher,
  ) => Promise<StoredRoute>;
  readonly reroute: (session: Session, planned: StoredRoute, input: RerouteInput) => Promise<StoredRoute>;
};

export const createPlanner = ({ database, services, now }: Dependencies): Planner => {
  const knownStops = createStopFinder(database, services.map.findStops);
  const engineOf = (rider: Rider, wishes: RideWishes): RouteEngine =>
    services.engineFor(wishes.bike ?? rider.bike);

  const plan = async (rider: Rider, order: Order): Promise<{ facts: RouteFacts; name: string }> => {
    const { wishes, start, seed, watch } = order;
    const model = riderModel(rider, wishes.bike);
    const map = { silent: false };
    /** A ride without its stop beats no ride, so a silent map service is not fatal. */
    const findStops: StopFinder = async (kind, around, radius) => {
      const places = await orElse(knownStops(kind, around, radius), null);
      map.silent = places === null;
      return places ?? [];
    };
    const loop = await generateLoop(
      { rider: model, seed, start, wishes },
      engineOf(rider, wishes),
      findStops,
      // Without the lie of the land, loops are tried in every direction.
      async (around, reach) => orElse(services.terrain(around, reach), null),
      watch,
    ).catch((error: unknown) => explain(error));
    watch({ step: 'found' });
    const facts = describeRoute(loop, model, wishes, loop.stop);
    const [longest] = facts.sections.toSorted((a, b) => b.to - b.from - (a.to - a.from));
    const name = await titleFor({ database, services }, order.userId, {
      ascent: facts.ascent,
      distance: facts.distance,
      mainKind: longest?.kind ?? 'flat',
      seed,
      startHour: localHour(order.startTime),
      stopName: loop.stop?.label ?? null,
      unpavedShare: unpavedShare(facts),
      wishes,
    });
    return { facts: map.silent ? { ...facts, stopUnknown: true } : facts, name };
  };

  return {
    generate: async (session, input, look, watch) => {
      await checkAllowance(database, session.userId, now());
      const rider = await findRider(database, session);
      const { facts, name } = await plan(rider, { ...input, seed: anySeed(), userId: session.userId, watch });
      const { color, name: profileName } = look ?? CUSTOM;
      return storeRoute(
        database,
        {
          body: { ...facts, color, profileName },
          name,
          profileId: input.profileId,
          startTime: input.startTime,
          suggestedFor: null,
          userId: session.userId,
        },
        now(),
      );
    },
    reroute: async (session, planned, { position, reason, time }) => {
      await checkAllowance(database, session.userId, now());
      const rider = await findRider(database, session);
      const { track, wishes, color, profileName, profileId, name, start } = planned.route;
      const engine = services.engineFor(wishes.bike ?? rider.bike, true);
      const goHome = reason === 'rain' || reason === 'tired';
      const way = goHome
        ? generateReturn(position, start, { ...wishes, elevation: 'flat' }, engine)
        : generateRejoin(
            position,
            { at: nearestOnTrack(track, position).at, blocked: reason === 'blocked', track },
            wishes,
            engine,
          );
      const line = await way.catch((error: unknown) => explain(error, NO_WAY));
      return storeRoute(
        database,
        {
          body: { ...describeRoute(line, riderModel(rider, wishes.bike), wishes, null), color, profileName },
          name: goHome ? 'The way home' : name,
          profileId,
          startTime: time,
          suggestedFor: null,
          userId: session.userId,
        },
        now(),
      );
    },
    suggest: async (session, profile, { start, startTime, refresh }, watch) => {
      const rider = await findRider(database, session);
      const key = [
        profile.id,
        start.lat.toFixed(2),
        start.lon.toFixed(2),
        seedOf(JSON.stringify([SEARCH, profile.wishes, rider.bike, rider.level, rider.averageSpeed])),
      ].join('|');
      const { latest, made } = await findSuggested(database, session.userId, key);
      if (latest !== null && !refresh && isFresh(latest, now())) {
        const planned = Date.parse(latest.route.startTime);
        return planned > now() && latest.route.saved
          ? latest
          : updateRoute(database, session.userId, latest.route.id, { startTime });
      }
      await checkAllowance(database, session.userId, now());
      const order = { seed: seedOf(key) + made, start, startTime, userId: session.userId, watch };
      const { facts, name } = await plan(rider, { ...order, wishes: profile.wishes });
      return storeRoute(
        database,
        {
          body: { ...facts, color: profile.color, profileName: profile.name },
          name,
          profileId: profile.id,
          startTime,
          suggestedFor: key,
          userId: session.userId,
        },
        now(),
      );
    },
  };
};
