/** Lays out the built web app and API the way Vercel expects them: https://vercel.com/docs/build-output-api */
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const APPS = path.resolve(import.meta.dirname, '../apps');
const OUTPUT = path.join(APPS, 'web/.vercel/output');
const API = path.join(OUTPUT, 'functions/api.func');

const writeJson = async (file: string, value: unknown): Promise<void> =>
  writeFile(file, `${JSON.stringify(value, null, 2)}\n`);

await rm(OUTPUT, { force: true, recursive: true });
await mkdir(API, { recursive: true });
await cp(path.join(APPS, 'web/dist'), path.join(OUTPUT, 'static'), { recursive: true });
await cp(path.join(APPS, 'api/dist'), API, { recursive: true });
await writeJson(path.join(API, 'package.json'), { type: 'module' });
await writeJson(path.join(API, '.vc-config.json'), {
  handler: 'index.mjs',
  launcherType: 'Nodejs',
  // Finding a loop asks the routing service several times.
  maxDuration: 60,
  // Next to the database, which is in Frankfurt.
  regions: ['fra1'],
  runtime: 'nodejs24.x',
  supportsResponseStreaming: true,
});
await writeJson(path.join(OUTPUT, 'config.json'), {
  routes: [
    { dest: '/api', src: '/api(?:/.*)?' },
    {
      continue: true,
      headers: { 'cache-control': 'public, max-age=31536000, immutable' },
      src: '/assets/.*',
    },
    { handle: 'filesystem' },
    // Every other address belongs to the web app's own router.
    { dest: '/index.html', src: '/.*' },
  ],
  version: 3,
});
process.stdout.write('The output for Vercel is ready.\n');
