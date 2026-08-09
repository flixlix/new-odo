import type { ApiError, GenerateLoopRequest, LoopPreview } from "./generate.js";
import { GENERATE_PATH } from "./generate.js";

export type GenerateClientOptions = {
  baseUrl: string;
  getAccessToken: () => Promise<string | null> | string | null;
  fetch?: typeof fetch;
};

export type GenerateResult =
  | { ok: true; preview: LoopPreview }
  | { ok: false; error: ApiError; status: number };

export function createGenerateClient(options: GenerateClientOptions) {
  const fetchImpl = options.fetch ?? fetch;

  return {
    async generate(request: GenerateLoopRequest): Promise<GenerateResult> {
      const token = await options.getAccessToken();
      if (!token) {
        return {
          ok: false,
          status: 401,
          error: {
            code: "unauthorized",
            message: "Sign in required to generate a Loop.",
            retryable: false,
          },
        };
      }

      const response = await fetchImpl(
        new URL(GENERATE_PATH, ensureTrailingSlash(options.baseUrl)).toString(),
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(request),
        },
      );

      const body = (await response.json()) as LoopPreview | ApiError;
      if (!response.ok) {
        return {
          ok: false,
          status: response.status,
          error: body as ApiError,
        };
      }

      return { ok: true, preview: body as LoopPreview };
    },
  };
}

function ensureTrailingSlash(baseUrl: string) {
  return baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
}
