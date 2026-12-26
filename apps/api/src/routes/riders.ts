import { Onboarding, RiderUpdate, RouteProfileInput } from '@odo/contract';
import { Hono } from 'hono';

import { body } from '#api/context.ts';
import type { Dependencies, SignedIn } from '#api/context.ts';
import {
  createProfile,
  deleteProfile,
  findRider,
  listProfiles,
  onboard,
  updateProfile,
  updateRider,
} from '#api/riders.ts';

export const riderRoutes = ({ database }: Dependencies): Hono<SignedIn> =>
  new Hono<SignedIn>()
    .get('/rider', async (context) => context.json(await findRider(database, context.var.session)))
    .patch('/rider', body(RiderUpdate), async (context) =>
      context.json(await updateRider(database, context.var.session, context.req.valid('json'))),
    )
    .post('/rider/onboarding', body(Onboarding), async (context) =>
      context.json(await onboard(database, context.var.session, context.req.valid('json'))),
    )
    .get('/profiles', async (context) =>
      context.json(await listProfiles(database, context.var.session.userId)),
    )
    .post('/profiles', body(RouteProfileInput), async (context) =>
      context.json(await createProfile(database, context.var.session.userId, context.req.valid('json')), 201),
    )
    .put('/profiles/:id', body(RouteProfileInput), async (context) =>
      context.json(
        await updateProfile(
          database,
          context.var.session.userId,
          context.req.param('id'),
          context.req.valid('json'),
        ),
      ),
    )
    .delete('/profiles/:id', async (context) => {
      await deleteProfile(database, context.var.session.userId, context.req.param('id'));
      return context.body(null, 204);
    });
