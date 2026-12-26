import type { LatLon, Route, TrackPoint, Turn } from '@odo/contract';

import { nearestOnTrack, sliceTrack, trackLength } from './geo.ts';
import type { Nearest } from './geo.ts';

/** Further from the line than this, and the rider has left the route. */
const OFF_ROUTE = 60;

/**
 * Where on the route the rider is. Loops cross themselves and end where they
 * start, so the stretch just ahead of the last known spot wins if it fits.
 */
export const followTrack = (track: readonly TrackPoint[], position: LatLon, previous: number): Nearest => {
  // Cut to size, as points can be far apart on straight roads.
  const ahead = sliceTrack(track, Math.max(0, previous - 150), Math.min(trackLength(track), previous + 1500));
  const near = nearestOnTrack(ahead, position);
  return near.offset <= OFF_ROUTE ? near : nearestOnTrack(track, position);
};

export type Guidance = {
  readonly at: number;
  readonly offRoute: boolean;
  /** Metres still to go. */
  readonly remaining: number;
  /** Seconds still to go, at the pace planned for this route. */
  readonly remainingTime: number;
  readonly next: Turn | null;
  /** Metres to the next turn. */
  readonly nextIn: number;
  readonly arrived: boolean;
};

/** Everything the navigation screen says about a position. */
export const guide = (
  route: Pick<Route, 'duration' | 'track' | 'turns'>,
  position: LatLon,
  previous: number,
): Guidance => {
  const total = trackLength(route.track);
  const { at, offset } = followTrack(route.track, position, previous);
  const next = route.turns.find((turn) => turn.at > at + 5) ?? null;
  const remaining = total - at;
  return {
    arrived: remaining < 40 && at > total * 0.8 && offset <= OFF_ROUTE,
    at,
    next,
    nextIn: (next?.at ?? total) - at,
    offRoute: offset > OFF_ROUTE,
    remaining,
    remainingTime: (route.duration * remaining) / total,
  };
};
