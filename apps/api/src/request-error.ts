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
