import type { DrawnInput, StopPoint } from '@odo/contract';
import { describeRoute, riderModel, toLine } from '@odo/engine';
import type { RawRoute, WayTags } from '@odo/engine';

import type { Session } from './auth.ts';
import type { Dependencies } from './context.ts';
import { RequestError } from './request-error.ts';
import { findRider } from './riders.ts';
import { checkAllowance, findRoute, redrawRoute, storeRoute } from './route-store.ts';
import type { StoredRoute } from './route-store.ts';

const LOOK = { color: '#088559', profileName: 'Drawn by you' } as const;

const unreadable = (): RequestError =>
  new RequestError('invalid', 'This route is damaged. Try to draw it again.');

/** Undoes the packing that keeps the request small. */
const unpack = ({ junctions, points, runs, tags }: DrawnInput): RawRoute => {
  const ways: WayTags[] = [];
  for (const [kind, count] of runs) {
    const way = tags[kind];
    if (way === undefined || ways.length + count > points.length - 1) {
      throw unreadable();
    }
    ways.push(...Array.from({ length: count }, () => way));
  }
  if (ways.length !== points.length - 1) {
    throw unreadable();
  }
  return { junctions, points: points.map(([lon, lat, elevation]) => ({ elevation, lat, lon })), ways };
};

/** Keeps a route that a rider drew. What odo says about it follows from the line, like for every other. */
export const storeDrawn = async (
  { database, now }: Dependencies,
  session: Session,
  input: DrawnInput,
): Promise<StoredRoute> => {
  const { name, replaces, startTime, waypoints, wishes } = input;
  const rider = await findRider(database, session);
  const line = toLine(unpack(input));
  if (line.track.length < 2) {
    throw unreadable();
  }
  const facts = describeRoute(line, riderModel(rider, wishes.bike), wishes, null);
  const stops = waypoints.flatMap(({ at, label, lat, lon, stop }): StopPoint[] =>
    stop === undefined ? [] : [{ at, kind: stop, label: label ?? 'Stop', lat, lon }],
  );
  const { userId } = session;
  const route = { body: { ...facts, ...LOOK, stops, waypoints }, name, startTime, userId };
  if (replaces !== null) {
    const { route: before } = await findRoute(database, userId, replaces);
    // What somebody has ridden stays the way it was, and so does a ride that odo made.
    if (before.waypoints !== undefined && !before.ridden) {
      return redrawRoute(database, replaces, route);
    }
  }
  await checkAllowance(database, userId, now());
  return storeRoute(database, { ...route, profileId: null, saved: true, suggestedFor: null }, now());
};
