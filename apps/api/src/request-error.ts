import process from 'node:process';

import type { ApiErrorCode } from '@odo/contract';

const STATUS = {
  internal: 500,
  invalid: 400,
  no_route: 422,
  not_found: 404,
  too_many: 429,
  unauthorized: 401,
  upstream: 502,
} as const satisfies Record<ApiErrorCode, number>;

/** A failure the client is told about. The message is written for the rider. */
export class RequestError extends Error {
  public override readonly name = 'RequestError';
  public readonly code: ApiErrorCode;

  public constructor(code: ApiErrorCode, message: string, options?: { readonly cause: unknown }) {
    super(message, options);
    this.code = code;
  }

  public get status(): (typeof STATUS)[ApiErrorCode] {
    return STATUS[this.code];
  }
}

/** What to tell the rider about any error. The log gets to know what was behind it. */
export const failureOf = (error: unknown, where: string): RequestError => {
  if (error instanceof RequestError) {
    if (error.cause instanceof Error) {
      process.stderr.write(`${where}: ${error.cause.message}\n`);
    }
    return error;
  }
  process.stderr.write(
    `${where}: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
  );
  return new RequestError('internal', 'Something went wrong on our side.');
};
