import { DrawnInput, GenerateInput, RerouteInput, RoadInput, RouteUpdate, SuggestInput } from '@odo/contract';
import { toGpx } from '@odo/engine';
import { Hono } from 'hono';
import type { Context } from 'hono';
import { z } from 'zod';

import { photosAlong } from '#api/community.ts';
import { createComputers } from '#api/computers.ts';
import { conditionsFor } from '#api/conditions.ts';
import { body, query } from '#api/context.ts';
import type { Dependencies, SignedIn } from '#api/context.ts';
import { storeDrawn } from '#api/drawn.ts';
import { lightFor } from '#api/light.ts';
import { findRoadLines } from '#api/lines.ts';
import { createPlanner } from '#api/planner.ts';
import { findProfile, findRider } from '#api/riders.ts';
import { deleteRoute, findRoute, findShared, listRoutes, shareRoute, updateRoute } from '#api/route-store.ts';
import type { StoredRoute } from '#api/route-store.ts';

const StartTime = z.object({ startTime: z.iso.datetime({ offset: true }).optional() });

const gpxResponse = (context: Context, { route }: StoredRoute): Response => {
  const file = route.name.replaceAll(/[^\w-]+/gu, '-').toLowerCase();
  return context.body(toGpx(route.name, route.track, route.stops), 200, {
    'content-disposition': `attachment; filename="${file}.gpx"`,
    'content-type': 'application/gpx+xml; charset=utf-8',
  });
};

export const rideRoutes = (dependencies: Dependencies): Hono<SignedIn> => {
  const { database } = dependencies;
  const computers = createComputers(dependencies);
  const planner = createPlanner(dependencies);
  return new Hono<SignedIn>()
    .post('/profiles/:id/suggestion', body(SuggestInput), async (context) => {
      const { session } = context.var;
      const profile = await findProfile(database, session.userId, context.req.param('id'));
      const { route } = await planner.suggest(session, profile, context.req.valid('json'));
      return context.json(route);
    })
    .get('/routes', async (context) => context.json(await listRoutes(database, context.var.session.userId)))
    .post('/routes', body(GenerateInput), async (context) => {
      const { session } = context.var;
      const input = context.req.valid('json');
      const look =
        input.profileId === null ? null : await findProfile(database, session.userId, input.profileId);
      const { route } = await planner.generate(session, input, look);
      return context.json(route, 201);
    })
    .post('/drawn', body(DrawnInput), async (context) => {
      const { route } = await storeDrawn(dependencies, context.var.session, context.req.valid('json'));
      return context.json(route, 201);
    })
    .post('/lines', body(RoadInput), async (context) =>
      context.json(await findRoadLines(dependencies.services, context.req.valid('json'))),
    )
    .get('/routes/:id', async (context) => {
      const { route } = await findRoute(database, context.var.session.userId, context.req.param('id'));
      return context.json(route);
    })
    .patch('/routes/:id', body(RouteUpdate), async (context) => {
      const { userId } = context.var.session;
      const update = context.req.valid('json');
      const stored = await updateRoute(database, userId, context.req.param('id'), update);
      if (update.saved === true) {
        await computers.sendSaved(userId, stored);
      }
      return context.json(stored.route);
    })
    .delete('/routes/:id', async (context) => {
      await deleteRoute(database, context.var.session.userId, context.req.param('id'));
      return context.body(null, 204);
    })
    .post('/routes/:id/reroute', body(RerouteInput), async (context) => {
      const { session } = context.var;
      const planned = await findRoute(database, session.userId, context.req.param('id'));
      const { route } = await planner.reroute(session, planned, context.req.valid('json'));
      return context.json(route, 201);
    })
    .get('/routes/:id/conditions', query(StartTime), async (context) => {
      const { session } = context.var;
      const stored = await findRoute(database, session.userId, context.req.param('id'));
      const startTime = context.req.valid('query').startTime ?? stored.route.startTime;
      const rider = await findRider(database, session);
      return context.json(await conditionsFor(dependencies, stored, rider, startTime));
    })
    .get('/routes/:id/light', query(StartTime), async (context) => {
      const { route } = await findRoute(database, context.var.session.userId, context.req.param('id'));
      const { startTime = route.startTime } = context.req.valid('query');
      return context.json(await lightFor(dependencies, route, startTime));
    })
    .get('/routes/:id/photos', async (context) => {
      const { route } = await findRoute(database, context.var.session.userId, context.req.param('id'));
      return context.json(await photosAlong(dependencies, route));
    })
    .get('/routes/:id/gpx', async (context) =>
      gpxResponse(context, await findRoute(database, context.var.session.userId, context.req.param('id'))),
    )
    .post('/routes/:id/share', async (context) => {
      const shareId = await shareRoute(database, context.var.session.userId, context.req.param('id'));
      return context.json({ path: `/r/${shareId}`, shareId });
    });
};

/** A shared route is public to whoever has its link, without who made it. */
const VISITOR = {
  averageSpeed: null,
  bike: 'gravel',
  calibration: { capacity: 1, rides: 0, speed: 1, trafficTolerance: 0, unpavedTaste: 0 },
  level: 'intermediate',
  usualMinutes: 120,
} as const;

export const sharedRoutes = (dependencies: Dependencies): Hono => {
  const { database } = dependencies;
  return new Hono()
    .get('/shared/:shareId', async (context) => {
      const { route } = await findShared(database, context.req.param('shareId'));
      return context.json({ ...route, profileId: null, ridden: false, saved: false });
    })
    .get('/shared/:shareId/conditions', query(StartTime), async (context) => {
      const stored = await findShared(database, context.req.param('shareId'));
      const startTime = context.req.valid('query').startTime ?? stored.route.startTime;
      return context.json(await conditionsFor(dependencies, stored, VISITOR, startTime));
    })
    .get('/shared/:shareId/light', query(StartTime), async (context) => {
      const { route } = await findShared(database, context.req.param('shareId'));
      const { startTime = route.startTime } = context.req.valid('query');
      return context.json(await lightFor(dependencies, route, startTime));
    })
    .get('/shared/:shareId/photos', async (context) => {
      const { route } = await findShared(database, context.req.param('shareId'));
      return context.json(await photosAlong(dependencies, route));
    })
    .get('/shared/:shareId/gpx', async (context) =>
      gpxResponse(context, await findShared(database, context.req.param('shareId'))),
    );
};
