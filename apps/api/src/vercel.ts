import { getRequestListener } from '@hono/node-server';
import { waitUntil } from '@vercel/functions';

import { appFromEnvironment } from './environment.ts';

const app = await appFromEnvironment(waitUntil);

/** The API as one Vercel function. `scripts/vercel-output.ts` puts it next to the web app. */
// Vercel looks for a default export.
// oxlint-disable-next-line import/no-default-export
export default getRequestListener(app.fetch);
