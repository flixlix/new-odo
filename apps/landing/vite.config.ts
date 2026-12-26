import { defineConfig } from 'vite-plus';

import {
  LOOPS,
  TOPICS,
  factsOf,
  longRide,
  loopRoutes,
  rideGraph,
  rideRoute,
  riderSteps,
  sparkline,
} from './src/draw.ts';

/** What `<!-- draw:name -->` in index.html stands for. */
const DRAWINGS: ReadonlyMap<string, string> = new Map([
  ['loops', loopRoutes()],
  ['ride', rideRoute()],
  ['long-ride', longRide()],
  ['rider-steps', `<style>${riderSteps()}</style>`],
  ...LOOPS.flatMap((name): [string, string][] => [
    [`spark-${name}`, sparkline(name)],
    [`facts-${name}`, factsOf(name)],
  ]),
  ...TOPICS.map((topic): [string, string] => [`graph-${topic}`, rideGraph(topic)]),
]);

const draw = (_: string, name: string): string => {
  const drawing = DRAWINGS.get(name);
  if (drawing === undefined) {
    throw new Error(`There is no drawing called ${name}.`);
  }
  return drawing;
};

export default defineConfig({
  build: { target: 'es2023' },
  plugins: [
    {
      name: 'odo-drawings',
      transformIndexHtml: (html): string => html.replaceAll(/<!-- draw:(?<name>[\w-]+) -->/gu, draw),
    },
  ],
  preview: { port: 5174 },
  server: { port: 5174 },
});
