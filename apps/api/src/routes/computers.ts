import { ComputerConnection, ComputerUpdate } from '@odo/contract';
import { Hono } from 'hono';

import { createComputers } from '#api/computers.ts';
import { body } from '#api/context.ts';
import type { Dependencies, SignedIn } from '#api/context.ts';
import { findRoute } from '#api/route-store.ts';

export const computerRoutes = (dependencies: Dependencies): Hono<SignedIn> => {
  const { database } = dependencies;
  const computers = createComputers(dependencies);
  return new Hono<SignedIn>()
    .get('/computer', async (context) => context.json(await computers.find(context.var.session.userId)))
    .put('/computer', body(ComputerConnection), async (context) =>
      context.json(await computers.connect(context.var.session.userId, context.req.valid('json'))),
    )
    .patch('/computer', body(ComputerUpdate), async (context) =>
      context.json(await computers.update(context.var.session.userId, context.req.valid('json'))),
    )
    .delete('/computer', async (context) =>
      context.json(await computers.disconnect(context.var.session.userId)),
    )
    .get('/routes/:id/delivery', async (context) => {
      const { route } = await findRoute(database, context.var.session.userId, context.req.param('id'));
      return context.json(await computers.deliveryOf(route.id));
    })
    .post('/routes/:id/delivery', async (context) => {
      const { userId } = context.var.session;
      const stored = await findRoute(database, userId, context.req.param('id'));
      return context.json(await computers.send(userId, stored), 202);
    });
};
