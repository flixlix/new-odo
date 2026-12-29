import { ApiError, Route, SEARCH_NEWS, SearchNews } from '@odo/contract';
import type { ApiErrorCode, SearchStep } from '@odo/contract';
import { z } from 'zod';

export class ApiFailureError extends Error {
  public override readonly name = 'ApiFailureError';
  public readonly code: ApiErrorCode | 'offline';

  public constructor(code: ApiErrorCode | 'offline', message: string) {
    super(message);
    this.code = code;
  }
}

type Method = 'DELETE' | 'GET' | 'PATCH' | 'POST' | 'PUT';

const offline = (): ApiFailureError =>
  new ApiFailureError('offline', 'odo is not reachable. Check your connection.');
const trouble = (): ApiFailureError =>
  new ApiFailureError('internal', 'odo is having trouble right now. Try again in a moment.');

const ask = async (path: string, init: RequestInit): Promise<Response> => {
  try {
    return await fetch(`/api${path}`, { credentials: 'same-origin', ...init });
  } catch {
    throw offline();
  }
};

const answerOf = async (response: Response): Promise<unknown> => {
  // A server that is down answers with a page or plain text, which is no news a rider can use.
  const answer: unknown = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const failure = ApiError.safeParse(answer);
    throw failure.success
      ? new ApiFailureError(failure.data.error.code, failure.data.error.message)
      : trouble();
  }
  return answer;
};

const send = async (method: Method, path: string, body?: unknown): Promise<unknown> =>
  answerOf(
    await ask(path, {
      method,
      ...(body === undefined
        ? {}
        : { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }),
    }),
  );

/** Calls the API and checks the answer against the contract. */
export const request = async <Schema extends z.ZodType>(
  method: Method,
  path: string,
  schema: Schema,
  body?: unknown,
): Promise<z.output<Schema>> => schema.parse(await send(method, path, body));

/** The lines of an answer, each as soon as it is complete. */
const linesOf = async function* linesOf(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let rest = '';
  for (;;) {
    // Every piece follows the one before.
    // oxlint-disable-next-line no-await-in-loop
    const { done, value } = await reader.read().catch(() => {
      throw offline();
    });
    if (done) {
      return;
    }
    const lines = `${rest}${decoder.decode(value, { stream: true })}`.split('\n');
    rest = lines.pop() ?? '';
    yield* lines;
  }
};

/** Asks for a ride, and tells what odo does until it has one. */
export const searchRide = async (
  path: string,
  input: unknown,
  onStep: (step: SearchStep) => void,
  signal: AbortSignal | null = null,
): Promise<Route> => {
  const response = await ask(path, {
    body: JSON.stringify(input),
    headers: { accept: SEARCH_NEWS, 'content-type': 'application/json' },
    method: 'POST',
    signal,
  });
  if (response.body === null || response.headers.get('content-type') !== SEARCH_NEWS) {
    return Route.parse(await answerOf(response));
  }
  for await (const line of linesOf(response.body)) {
    const news = SearchNews.parse(JSON.parse(line));
    if (news.step === 'done') {
      return news.route;
    }
    if (news.step === 'failed') {
      throw new ApiFailureError(news.error.code, news.error.message);
    }
    onStep(news);
  }
  throw trouble();
};

const AuthProblem = z.object({ code: z.string().optional(), message: z.string().optional() });

const FRIENDLY: Readonly<Record<string, string>> = {
  INVALID_EMAIL_OR_PASSWORD: 'That email and password do not match.',
  INVALID_PASSWORD: 'That password is not right.',
  PASSWORD_TOO_SHORT: 'Use at least 8 characters.',
  USER_ALREADY_EXISTS: 'There is already an account with this email. Sign in instead.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'There is already an account with this email. Sign in instead.',
};

const authenticate = async (path: string, body: unknown): Promise<void> => {
  const response = await fetch(`/api/auth/${path}`, {
    body: JSON.stringify(body),
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    method: 'POST',
  }).catch(() => null);
  if (response === null) {
    throw new ApiFailureError('offline', 'odo is not reachable. Check your connection.');
  }
  if (!response.ok) {
    const problem = AuthProblem.safeParse(await response.json().catch(() => null));
    const { code = '', message } = problem.success ? problem.data : {};
    throw new ApiFailureError('unauthorized', FRIENDLY[code] ?? message ?? 'That did not work. Try again.');
  }
};

export type Credentials = { readonly email: string; readonly password: string };

export const signIn = async (credentials: Credentials): Promise<void> =>
  authenticate('sign-in/email', credentials);
export const signUp = async (credentials: Credentials & { readonly name: string }): Promise<void> =>
  authenticate('sign-up/email', credentials);
export const signOut = async (): Promise<void> => authenticate('sign-out', {});
export const deleteAccount = async (password: string): Promise<void> =>
  authenticate('delete-user', { password });
