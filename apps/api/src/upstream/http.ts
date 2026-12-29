import type { z } from 'zod';

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** A map, routing or weather service that failed or could not be reached. */
export class UpstreamError extends Error {
  public override readonly name = 'UpstreamError';
  public readonly status: number | null;

  public constructor(service: string, status: number | null, detail: string) {
    super(`${service}: ${status === null ? '' : `${status} `}${detail.slice(0, 400)}`);
    this.status = status;
  }
}

/** Node says only "fetch failed". Why it failed, such as a refused connection, is in the causes below. */
const reasonOf = (error: unknown): string => {
  if (!(error instanceof Error)) {
    return String(error);
  }
  const code = 'code' in error && typeof error.code === 'string' ? ` (${error.code})` : '';
  const below: readonly unknown[] = error instanceof AggregateError ? error.errors : [error.cause];
  return [`${String(error)}${code}`, ...below.filter((cause) => cause !== undefined).map(reasonOf)].join(
    ' < ',
  );
};

export type Client = {
  /** Any other kind of request. An empty answer counts as `null`. */
  readonly call: <Schema extends z.ZodType>(
    url: URL,
    init: RequestInit,
    schema: Schema,
  ) => Promise<z.output<Schema>>;
  /** A whole file, or the part of it from one byte up to another. */
  readonly bytes: (url: URL, from?: number, to?: number) => Promise<Uint8Array<ArrayBuffer>>;
  readonly get: <Schema extends z.ZodType>(
    url: URL,
    schema: Schema,
    turn?: number,
  ) => Promise<z.output<Schema>>;
  readonly post: <Schema extends z.ZodType>(
    url: URL,
    body: URLSearchParams,
    schema: Schema,
  ) => Promise<z.output<Schema>>;
};

type ClientOptions = {
  readonly service: string;
  readonly fetch: Fetch;
  readonly timeout: number;
  /** Requests sent at the same time. Public services ask for restraint. */
  readonly parallel: number;
};

/** Lets `parallel` tasks run at once and queues the others, those with the lowest turn first. */
const limiter = (
  parallel: number,
): (<Result>(task: () => Promise<Result>, turn: number) => Promise<Result>) => {
  const waiting: { readonly turn: number; readonly go: () => void }[] = [];
  let running = 0;
  return async (task, rank) => {
    if (running >= parallel) {
      const turn = Promise.withResolvers<null>();
      const behind = waiting.findIndex((other) => other.turn > rank);
      waiting.splice(behind === -1 ? waiting.length : behind, 0, {
        go: () => {
          turn.resolve(null);
        },
        turn: rank,
      });
      await turn.promise;
    }
    running += 1;
    try {
      return await task();
    } finally {
      running -= 1;
      waiting.shift()?.go();
    }
  };
};

export const createClient = ({ service, fetch, timeout, parallel }: ClientOptions): Client => {
  const limit = limiter(parallel);
  const send = async (url: URL, init: RequestInit, accept: string): Promise<Response> => {
    const headers = new Headers(init.headers);
    headers.set('accept', accept);
    headers.set('user-agent', 'odo-route-planner/0.1');
    try {
      return await fetch(url.href, {
        ...init,
        headers,
        signal: AbortSignal.timeout(timeout),
      });
    } catch (error) {
      throw new UpstreamError(service, null, reasonOf(error));
    }
  };
  const request = async <Schema extends z.ZodType>(
    url: URL,
    init: RequestInit,
    schema: Schema,
    turn = 0,
  ): Promise<z.output<Schema>> =>
    limit(async () => {
      const response = await send(url, init, 'application/json');
      const text = await response.text();
      if (!response.ok) {
        throw new UpstreamError(service, response.status, text);
      }
      try {
        return schema.parse(text === '' ? null : JSON.parse(text));
      } catch (error) {
        throw new UpstreamError(service, response.status, `unexpected answer: ${String(error)}`);
      }
    }, turn);
  return {
    bytes: async (url, from, to) =>
      limit(async () => {
        const headers = from === undefined || to === undefined ? {} : { range: `bytes=${from}-${to - 1}` };
        const response = await send(url, { headers }, '*/*');
        if (!response.ok) {
          throw new UpstreamError(service, response.status, await response.text());
        }
        return new Uint8Array(await response.arrayBuffer());
      }, 0),
    call: async (url, init, schema) => request(url, init, schema),
    get: async (url, schema, turn) => request(url, {}, schema, turn),
    post: async (url, body, schema) => request(url, { body, method: 'POST' }, schema),
  };
};
