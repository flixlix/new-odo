import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const distDir = join(root, "..", "dist");
const mod = await import(pathToFileURL(join(distDir, "index.js")).href);

await mkdir(distDir, { recursive: true });
await writeFile(join(distDir, "tokens.css"), mod.toCssVariables(), "utf8");
