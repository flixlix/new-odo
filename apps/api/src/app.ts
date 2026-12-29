import process from 'node:process';

import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';

import { errorBody, requireSession } from './context.ts';
import type { Dependencies, SignedIn } from './context.ts';
import { RequestError } from './request-error.ts';
import { communityRoutes, photoRoutes } from './routes/community.ts';
import { computerRoutes } from './routes/computers.ts';
import { riderRoutes } from './routes/riders.ts';
import { rideRoutes, sharedRoutes } from './routes/rides.ts';

const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/iu;

/** The whole API. It knows nothing about the server or the database it runs on. */
export const createApp = (dependencies: Dependencies): Hono => {
  const signedIn = new Hono<SignedIn>()
    .use(requireSession(dependencies.auth))
    .route('/', riderRoutes(dependencies))
    .route('/', rideRoutes(dependencies))
    .route('/', communityRoutes(dependencies))
    .route('/', computerRoutes(dependencies));

  return (
    new Hono()
      .basePath('/api')
      .use(secureHeaders())
      .use(bodyLimit({ maxSize: 3 * 1024 * 1024 }))
      .use('/:collection{routes|profiles|photos}/:id/*', async (context, next) => {
        if (!UUID.test(context.req.param('id'))) {
          throw new RequestError('not_found', 'There is nothing here.');
        }
        await next();
      })
      .get('/health', (context) => context.json({ ok: true }))
      .on(['GET', 'POST'], '/auth/*', async (context) => dependencies.auth.handle(context.req.raw))
      .route('/', sharedRoutes(dependencies))
      .route('/', photoRoutes(dependencies))
      .route('/', signedIn)
      .notFound((context) => context.json(errorBody('not_found', 'There is nothing here.'), 404))
      // Hono's own signature.
      // oxlint-disable-next-line promise/prefer-await-to-callbacks
      .onError((error, context) => {
        if (error instanceof RequestError) {
          if (error.cause instanceof Error) {
            process.stderr.write(`${context.req.method} ${context.req.path}: ${error.cause.message}\n`);
          }
          return context.json(errorBody(error.code, error.message), error.status);
        }
        process.stderr.write(`${context.req.method} ${context.req.path}: ${error.stack ?? String(error)}\n`);
        return context.json(errorBody('internal', 'Something went wrong on our side.'), 500);
      })
  );
};
