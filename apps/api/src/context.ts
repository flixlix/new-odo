import { zValidator } from '@hono/zod-validator';
import type { ApiError, ApiErrorCode } from '@odo/contract';
import type { Database } from '@odo/db';
import type { MiddlewareHandler } from 'hono';
import { defineMiddleware } from 'hono/handler';
import type { z } from 'zod';

import type { Auth, Session } from './auth.ts';
import { RequestError } from './request-error.ts';
import type { Services } from './services.ts';

export type Dependencies = {
  readonly auth: Auth;
  readonly database: Database;
  readonly services: Services;
  readonly now: () => number;
  /** Finishes a task after the answer went out, and keeps the server awake for it. */
  readonly later: (task: Promise<void>) => void;
  /** Locks up what must not be readable in the database. */
  readonly secret: string;
};

export type SignedIn = { Variables: { session: Session } };

export const errorBody = (code: ApiErrorCode, message: string): ApiError => ({ error: { code, message } });

export const requireSession = (auth: Auth): MiddlewareHandler<SignedIn> =>
  defineMiddleware<SignedIn>(async (context, next) => {
    const session = await auth.sessionOf(context.req.raw.headers);
    if (session === null) {
      throw new RequestError('unauthorized', 'Please sign in first.');
    }
    context.set('session', session);
    await next();
  });

const complain = (error: z.core.$ZodError): never => {
  const [issue] = error.issues;
  throw new RequestError('invalid', `${issue?.path.join('.') ?? ''}: ${issue?.message ?? 'invalid'}`);
};

// The return types carry the parsed body to the handlers, so they are left to inference.
// oxlint-disable-next-line typescript/explicit-function-return-type, typescript/explicit-module-boundary-types
export const body = <Schema extends z.ZodType>(schema: Schema) =>
  zValidator('json', schema, (result) => (result.success ? undefined : complain(result.error)));

// oxlint-disable-next-line typescript/explicit-function-return-type, typescript/explicit-module-boundary-types
export const query = <Schema extends z.ZodType>(schema: Schema) =>
  zValidator('query', schema, (result) => (result.success ? undefined : complain(result.error)));
