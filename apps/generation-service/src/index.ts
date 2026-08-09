import type { HealthResponse } from "@odo-bike/api";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

const port = Number(process.env.PORT ?? 8787);

export function getHealth(): HealthResponse {
  return {
    status: "ok",
    graphhopper: "down",
  };
}

export function createAppServer() {
  return createServer((req, res) => {
    if (req.url === "/health" && req.method === "GET") {
      const body = JSON.stringify(getHealth());
      res.writeHead(200, {
        "content-type": "application/json",
      });
      res.end(body);
      return;
    }

    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ message: "not found" }));
  });
}

const entry = process.argv[1];
const isMain = entry !== undefined && import.meta.url === pathToFileURL(entry).href;

if (isMain) {
  const server = createAppServer();
  server.listen(port, () => {
    console.log(`generation-service listening on :${port}`);
  });
}
