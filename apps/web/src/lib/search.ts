import type { RideWishes, SearchStep, TrackPoint } from '@odo/contract';

import { formatDistance } from './format.ts';
import { placeParts } from './places.ts';

export type SketchedLoop = { readonly distance: number; readonly track: readonly TrackPoint[] };

/** The loops that odo has tried, the latest one last. */
export const loopsOf = (steps: readonly SearchStep[]): SketchedLoop[] =>
  steps.filter((step) => step.step === 'loop');

const BEFORE: Readonly<Record<RideWishes['stop'], string>> = {
  cafe: 'Looking for a good café',
  none: 'Looking at the land around you',
  swim: 'Looking for a place to swim',
  viewpoint: 'Looking for a view',
  water: 'Looking for drinking water',
};

const wordsForTry = ({ last, reason, stop }: Extract<SearchStep, { step: 'try' }>): string => {
  if (last !== null) {
    return reason === 'longer'
      ? `${formatDistance(last)} is too short, trying a longer loop`
      : `${formatDistance(last)} is too long, trying a shorter loop`;
  }
  if (stop !== null) {
    return `Trying a loop to ${placeParts(stop).name}`;
  }
  return reason === 'first' ? 'Trying a first loop' : 'Trying another way around';
};

/** What odo is doing right now, in the words of a friend who plans the ride. */
export const wordsFor = (steps: readonly SearchStep[], stop: RideWishes['stop']): string => {
  const step = steps.findLast((one) => one.step !== 'loop');
  if (step === undefined) {
    return BEFORE[stop];
  }
  return step.step === 'try' ? wordsForTry(step) : 'Found one, giving it a name';
};

/** The part of the SVG that a loop fills, with room for the rider on its edge. */
const BOX = { edge: 7, height: 78, width: 106 };

/** A track as the path of an SVG, as large as its box allows and in the middle of it. */
export const pathOf = (track: readonly TrackPoint[]): string => {
  const [first = [0, 0, 0, 0]] = track;
  // Degrees of longitude get shorter towards the poles.
  const squeeze = Math.cos((first[1] * Math.PI) / 180);
  const points = track.map(([lon, lat]) => ({ x: lon * squeeze, y: -lat }));
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min(
    (BOX.width - 2 * BOX.edge) / Math.max(right - left, 1e-6),
    (BOX.height - 2 * BOX.edge) / Math.max(bottom - top, 1e-6),
  );
  const place = ({ x, y }: { readonly x: number; readonly y: number }): string =>
    `${(BOX.width / 2 + (x - (left + right) / 2) * scale).toFixed(1)} ${(BOX.height / 2 + (y - (top + bottom) / 2) * scale).toFixed(1)}`;
  return `M${points.map(place).join('L')}`;
};
