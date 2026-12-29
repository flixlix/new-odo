import type { DrawnInput, RideWishes } from '@odo/contract';
import type { WayTags } from '@odo/engine';

import type { Joined } from './lines.ts';
import type { Plan } from './plan.ts';

const round = (value: number, digits: number): number => Math.round(value * 10 ** digits) / 10 ** digits;

type Paper = Pick<DrawnInput, 'name' | 'replaces' | 'startTime'> & { readonly wishes: RideWishes };

/** Makes a route small enough to send. Ways repeat a lot, so each kind goes along once. */
export const packRoute = (
  { points }: Plan,
  { marks, raw }: Joined,
  { name, replaces, startTime, wishes }: Paper,
): DrawnInput => {
  const kinds = new Map<string, number>();
  const tags: WayTags[] = [];
  const runs: [number, number][] = [];
  for (const way of raw.ways) {
    const key = JSON.stringify(way);
    const kind = kinds.get(key) ?? tags.push(way) - 1;
    kinds.set(key, kind);
    const last = runs.at(-1);
    if (last?.[0] === kind) {
      last[1] += 1;
    } else {
      runs.push([kind, 1]);
    }
  }
  return {
    junctions: raw.junctions.map(({ exit, lat, lon }) => ({ exit, lat, lon })),
    name,
    points: raw.points.map(({ elevation, lat, lon }) => [round(lon, 6), round(lat, 6), round(elevation, 1)]),
    replaces,
    runs,
    startTime,
    tags,
    waypoints: points.map(({ label, lat, lon, loose, stop }, index) => ({
      at: marks[index] ?? 0,
      lat,
      lon,
      ...(label === undefined ? {} : { label }),
      ...(loose === true ? { loose } : {}),
      ...(stop === undefined ? {} : { stop }),
    })),
    wishes,
  };
};
