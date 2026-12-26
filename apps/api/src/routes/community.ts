import { FeedbackInput, HazardInput, PhotoInput } from '@odo/contract';
import { Hono } from 'hono';
import { z } from 'zod';

import { addPhoto, findPhoto, giveFeedback, reportHazard } from '#api/community.ts';
import { body, query } from '#api/context.ts';
import type { Dependencies, SignedIn } from '#api/context.ts';
import { RequestError } from '#api/request-error.ts';

const degrees = (limit: number): z.ZodType<number> => z.coerce.number().min(-limit).max(limit);
const Search = z.object({
  lat: degrees(90).optional(),
  lon: degrees(180).optional(),
  q: z.string().trim().min(2).max(120),
});
const Position = z.object({ lat: degrees(90), lon: degrees(180) });

const unreachable = (error: unknown): never => {
  throw new RequestError('upstream', 'Place search is not answering. Try again in a moment.', {
    cause: error,
  });
};

export const communityRoutes = ({ database, services }: Dependencies): Hono<SignedIn> =>
  new Hono<SignedIn>()
    .get('/places', query(Search), async (context) => {
      const { q, lat, lon } = context.req.valid('query');
      const near = lat === undefined || lon === undefined ? null : { lat, lon };
      return context.json(await services.places.search(q, near).catch(unreachable));
    })
    .get('/places/reverse', query(Position), async (context) =>
      context.json(await services.places.reverse(context.req.valid('query')).catch(unreachable)),
    )
    .post('/photos', body(PhotoInput), async (context) => {
      const id = await addPhoto(database, context.var.session.userId, context.req.valid('json'));
      return context.json({ id, url: `/api/photos/${id}` }, 201);
    })
    .post('/hazards', body(HazardInput), async (context) => {
      await reportHazard(database, context.var.session.userId, context.req.valid('json'));
      return context.body(null, 204);
    })
    .post('/feedback', body(FeedbackInput), async (context) =>
      context.json(await giveFeedback(database, context.var.session, context.req.valid('json'))),
    );

/** Photo addresses cannot be guessed and hold nothing about the rider, so image views can load them. */
export const photoRoutes = ({ database }: Dependencies): Hono =>
  new Hono().get('/photos/:id', async (context) => {
    const { data, mime } = await findPhoto(database, context.req.param('id'));
    return context.body(data, 200, {
      'cache-control': 'public, max-age=31536000, immutable',
      'content-type': mime,
      'x-content-type-options': 'nosniff',
    });
  });
