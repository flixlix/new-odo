import { SEARCH_NEWS } from '@odo/contract';
import type { SearchNews } from '@odo/contract';
import { unwatched } from '@odo/engine';
import type { SearchWatcher } from '@odo/engine';
import type { Context } from 'hono';
import { stream } from 'hono/streaming';

import { errorBody } from '#api/context.ts';
import { failureOf } from '#api/request-error.ts';
import type { StoredRoute } from '#api/route-store.ts';

/**
 * Answers with the ride that `search` finds. A client that asks for the news gets every step as it happens,
 * and any other only the ride. What fails after the first step can only be told in the last line.
 */
export const answerSearch = async (
  context: Context,
  status: 200 | 201,
  search: (watch: SearchWatcher) => Promise<StoredRoute>,
): Promise<Response> => {
  if (context.req.header('accept') !== SEARCH_NEWS) {
    const { route } = await search(unwatched);
    return context.json(route, status);
  }
  // Nothing on the way may collect the lines or hold them back.
  context.header('cache-control', 'no-store, no-transform');
  context.header('content-type', SEARCH_NEWS);
  context.status(status);
  return stream(context, async (output) => {
    const tell = async (news: SearchNews): Promise<void> => {
      await output.writeln(JSON.stringify(news));
    };
    try {
      const { route } = await search((step) => {
        void tell(step);
      });
      await tell({ route, step: 'done' });
    } catch (error) {
      const { code, message } = failureOf(error, `${context.req.method} ${context.req.path}`);
      await tell({ ...errorBody(code, message), step: 'failed' });
    }
  });
};
