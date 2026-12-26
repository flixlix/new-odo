import type { z } from 'zod';

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** A map, routing or weather service that failed or could not be reached. */
export class UpstreamError extends Error {
  public override readonly name = 'UpstreamError';
  public readonly status: number | null;

  public constructor(service: string, status: number | null, detail: string) {
    super(`${service}: ${status === null ? '' : `${status} `}${detail.slice(0, 200)}`);
    this.status = status;
  }
}

export type Client = {
  readonly get: <Schema extends z.ZodType>(url: URL, schema: Schema) => Promise<z.output<Schema>>;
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

/** Lets `parallel` tasks run at once and queues the others. */
const limiter = (parallel: number): (<Result>(task: () => Promise<Result>) => Promise<Result>) => {
  const waiting: (() => void)[] = [];
  let running = 0;
  return async (task) => {
    if (running >= parallel) {
      const turn = Promise.withResolvers<null>();
      waiting.push(() => {
        turn.resolve(null);
      });
      await turn.promise;
    }
    running += 1;
    try {
      return await task();
    } finally {
      running -= 1;
      waiting.shift()?.();
    }
  };
};

export const createClient = ({ service, fetch, timeout, parallel }: ClientOptions): Client => {
  const limit = limiter(parallel);
  const request = async <Schema extends z.ZodType>(
    url: URL,
    init: RequestInit,
    schema: Schema,
  ): Promise<z.output<Schema>> =>
    limit(async () => {
      const response = await fetch(url.href, {
        ...init,
        headers: { accept: 'application/json', 'user-agent': 'odo-route-planner/0.1' },
        signal: AbortSignal.timeout(timeout),
      }).catch((error: unknown) => {
        throw new UpstreamError(service, null, String(error));
      });
      const text = await response.text();
      if (!response.ok) {
        throw new UpstreamError(service, response.status, text);
      }
      try {
        return schema.parse(JSON.parse(text));
      } catch (error) {
        throw new UpstreamError(service, response.status, `unexpected answer: ${String(error)}`);
      }
    });
  return {
    get: async (url, schema) => request(url, {}, schema),
    post: async (url, body, schema) => request(url, { body, method: 'POST' }, schema),
  };
};
