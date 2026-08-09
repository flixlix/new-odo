import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const distDir = join(root, "..", "dist");
const iosColors = join(
  root,
  "..",
  "..",
  "..",
  "apps",
  "ios",
  "Odo",
  "Generated",
  "OdoColors.swift",
);
const mod = await import(pathToFileURL(join(distDir, "index.js")).href);
const { toSwiftColorExtension } = await import(
  pathToFileURL(join(distDir, "swift.js")).href
);

await mkdir(distDir, { recursive: true });
await writeFile(join(distDir, "tokens.css"), mod.toCssVariables(), "utf8");

await mkdir(dirname(iosColors), { recursive: true });
await writeFile(iosColors, toSwiftColorExtension(), "utf8");
