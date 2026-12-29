import type { TrackPoint } from '@odo/contract';
import { sliceTrack } from '@odo/engine';
import { colors } from '@odo/map-style';

import type { MapLine } from '#web/components/map-canvas.ts';

import type { Stretch } from './along.ts';

const EDGE = 8;
export const CORE = 5.5;

/** A route that stands out on every ground, because its edge is dark. */
export const outlined = (track: readonly TrackPoint[], color: string): MapLine[] => [
  { color: colors.text, track, width: EDGE },
  { color, track, width: CORE },
];

/** Something that was considered, and steps back behind what comes next. */
export const pale = (track: readonly TrackPoint[], color: string): MapLine => ({
  color: `${color}59`,
  track,
  width: 4,
});

/**
 * The same route, white where there is nothing to say and coloured where there is. Every colour lies there twice:
 * its round ends close the gaps where two colours meet in a bend, and its flat ends show exactly where it stops.
 */
export const painted = (
  track: readonly TrackPoint[],
  paints: readonly (Stretch & { readonly color: string })[],
): MapLine[] => [
  ...outlined(track, colors.surface),
  ...[false, true].flatMap((flat) =>
    paints.map(({ color, from, to }) => ({ color, flat, track: sliceTrack(track, from, to), width: CORE })),
  ),
];

/** One part of the way in green, and the rest just visible enough to see where it leads. */
export const highlighted = (track: readonly TrackPoint[], { from, to }: Stretch): MapLine[] => {
  const part = sliceTrack(track, from, to);
  return [
    { color: `${colors.text}55`, track, width: 6 },
    { color: colors.surface, track, width: 4 },
    { color: colors.surface, track: part, width: 9 },
    { color: colors.primary, track: part, width: 5.5 },
  ];
};
