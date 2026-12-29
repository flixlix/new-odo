import type { Climb } from '@odo/contract';

import type { Stretch } from '#web/lib/along.ts';

import type { Scale } from './scale.ts';

/** Metres of ascent from which a climb gets its number without being asked for, here and on the map. */
export const NOTABLE = 40;

/** The numbers of the climbs above their tops, as on the map. Where two would touch, the higher climb keeps its own. */
export const topsOf = (
  climbs: readonly Climb[],
  shown: Stretch,
  scale: Scale,
  { apart, least }: { readonly apart: number; readonly least: number },
): (readonly [number, Climb])[] => {
  const kept: (readonly [number, Climb])[] = [];
  const entries = [...climbs.entries()].toSorted(([, a], [, b]) => b.ascent - a.ascent);
  for (const [index, climb] of entries) {
    const inside = climb.to > shown.from && climb.to <= shown.to;
    const free = kept.every(([, { to }]) => Math.abs(scale.x(to) - scale.x(climb.to)) >= apart);
    if (climb.ascent >= least && inside && free) {
      kept.push([index, climb]);
    }
  }
  return kept;
};
