import type { LatLon, TrackPoint, Turn, TurnKind } from '@odo/contract';

import { bearingBetween, distanceBetween, normalizeBearing, pointAt, toLatLon, trackLength } from './geo.ts';
import type { Line } from './raw-route.ts';

/** Signed change of direction, positive to the right, measured a little before and after the junction. */
const angleAt = (track: readonly TrackPoint[], at: number): number => {
  const here = toLatLon(pointAt(track, at));
  const before = toLatLon(pointAt(track, Math.max(0, at - 22)));
  const after = toLatLon(pointAt(track, Math.min(trackLength(track), at + 22)));
  const change = normalizeBearing(bearingBetween(here, after) - bearingBetween(before, here));
  return change > 180 ? change - 360 : change;
};

const kindOf = (angle: number): TurnKind => {
  const size = Math.abs(angle);
  if (size < 22) {
    return 'straight';
  }
  if (size > 160) {
    return 'u_turn';
  }
  const side = angle > 0 ? 'right' : 'left';
  if (size < 50) {
    return `slight_${side}`;
  }
  return size > 120 ? `sharp_${side}` : side;
};

const indexNear = (track: readonly TrackPoint[], place: LatLon, from: number): number =>
  track.findIndex((point, index) => index >= from && distanceBetween(toLatLon(point), place) < 12);

/**
 * The router says where the rider has to decide, and the track says which way
 * it goes from there. That stays right after spurs have been cut out.
 */
export const findTurns = ({ track, junctions }: Line): Turn[] => {
  const turns: Turn[] = [];
  let from = 0;
  for (const junction of junctions) {
    const index = track.findIndex(
      (point, position) => position >= from && distanceBetween(toLatLon(point), junction) < 12,
    );
    const at = track[index]?.[3];
    const previous = turns.at(-1)?.at ?? 0;
    if (at !== undefined && at - previous > 15) {
      from = index;
      const kind = junction.exit === null ? kindOf(angleAt(track, at)) : 'roundabout';
      if (kind !== 'straight') {
        turns.push({ at: Math.round(at), exit: junction.exit, kind });
      }
    }
  }
  return turns;
};
