import { pathToFileURL } from "node:url";
import { createJwtAuthVerifier } from "./auth.js";
import { createFixtureRouter } from "./fixture-router.js";
import { createGraphHopperRouter } from "./graphhopper-router.js";
import { createMemoryRateLimiter } from "./rate-limit.js";
import { createAppServer } from "./server.js";
import { resolveSupabaseJwksUrl } from "./supabase-auth-env.js";

const port = Number(process.env.PORT ?? 8787);

const graphhopperUrl = process.env.GRAPHHOPPER_URL;
const allowFixtureRouter =
  process.env.ALLOW_FIXTURE_ROUTER === "1" ||
  (process.env.NODE_ENV !== "production" && !graphhopperUrl);

const router = graphhopperUrl
  ? createGraphHopperRouter({ baseUrl: graphhopperUrl })
  : allowFixtureRouter
    ? createFixtureRouter({
        up: process.env.GRAPHHOPPER_FIXTURE_UP !== "0",
      })
    : createFixtureRouter({ up: false });

const jwtSecret = process.env.SUPABASE_JWT_SECRET?.trim() || undefined;
const jwksUrl = resolveSupabaseJwksUrl(process.env);

const auth = createJwtAuthVerifier({
  jwtSecret,
  jwksUrl,
  allowDevBearer:
    !jwtSecret && !jwksUrl && process.env.NODE_ENV !== "production",
});

const rateLimiter = createMemoryRateLimiter({
  limit: Number(process.env.GENERATE_RATE_LIMIT ?? 30),
  windowMs: Number(process.env.GENERATE_RATE_WINDOW_MS ?? 60_000),
});

export { createAppServer, getHealth } from "./server.js";
export { createFixtureRouter } from "./fixture-router.js";
export { createGraphHopperRouter } from "./graphhopper-router.js";
export { createJwtAuthVerifier } from "./auth.js";
export { createMemoryRateLimiter } from "./rate-limit.js";
export { generateLoop } from "./generate.js";

const entry = process.argv[1];
const isMain = entry !== undefined && import.meta.url === pathToFileURL(entry).href;

if (isMain) {
  const server = createAppServer({ router, auth, rateLimiter });
  server.listen(port, () => {
    console.log(
      JSON.stringify({
        msg: "generation-service listening",
        port,
        router: graphhopperUrl ? "graphhopper" : "fixture",
      }),
    );
  });
}
