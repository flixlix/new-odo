import type { ApiError, GenerateLoopRequest, HealthResponse } from "@odo-bike/api";
import { GENERATE_PATH } from "@odo-bike/api";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AuthVerifier } from "./auth.js";
import { generateLoop } from "./generate.js";
import type { RateLimiter } from "./rate-limit.js";
import type { LoopRouter } from "./router-port.js";

export type AppDeps = {
  router: LoopRouter;
  auth: AuthVerifier;
  rateLimiter: RateLimiter;
};

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, authorization",
} as const;

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  if (chunks.length === 0) {
    return {};
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

function sendJson(
  res: ServerResponse,
  status: number,
  body: unknown,
  headers?: Record<string, string>,
) {
  res.writeHead(status, {
    "content-type": "application/json",
    ...corsHeaders,
    ...headers,
  });
  res.end(JSON.stringify(body));
}

export async function getHealth(router: LoopRouter): Promise<HealthResponse> {
  const graphhopper = (await router.isUp()) ? "up" : "down";
  if (graphhopper === "down") {
    return { status: "ok", graphhopper };
  }
  return { status: "ok", graphhopper };
}

export function createAppServer(deps: AppDeps) {
  return createServer((req, res) => {
    void handleRequest(deps, req, res);
  });
}

async function handleRequest(
  deps: AppDeps,
  req: IncomingMessage,
  res: ServerResponse,
) {
  try {
    if (req.method === "OPTIONS") {
      res.writeHead(204, corsHeaders);
      res.end();
      return;
    }

    if (req.url === "/health" && req.method === "GET") {
      sendJson(res, 200, await getHealth(deps.router));
      return;
    }

    if (req.url === GENERATE_PATH && req.method === "POST") {
      const auth = await deps.auth.verify(req.headers.authorization);
      if (!auth.ok) {
        const error: ApiError = {
          code: "unauthorized",
          message: "Valid Supabase JWT required.",
          retryable: false,
        };
        sendJson(res, 401, error);
        return;
      }

      const limit = deps.rateLimiter.take(auth.accountId);
      if (!limit.allowed) {
        const error: ApiError = {
          code: "rate_limited",
          message: "Generate rate limit exceeded for this Account.",
          retryable: true,
        };
        sendJson(res, 429, error, {
          "retry-after": String(Math.ceil(limit.retryAfterMs / 1000)),
        });
        return;
      }

      const body = (await readJson(req)) as GenerateLoopRequest;
      const outcome = await generateLoop(deps.router, body);
      if (!outcome.ok) {
        sendJson(res, outcome.status, outcome.error);
        return;
      }
      sendJson(res, 200, outcome.preview);
      return;
    }

    sendJson(res, 404, { message: "not found" });
  } catch (error) {
    console.error("generation-service error", error);
    const body: ApiError = {
      code: "dependency_down",
      message: "Unexpected generation failure.",
      retryable: true,
    };
    sendJson(res, 500, body);
  }
}
