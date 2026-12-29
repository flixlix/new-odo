import type { LatLon, RideWishes, RoadInput, RoadLines } from '@odo/contract';
import { distanceBetween } from '@odo/engine';
import type { RawRoute } from '@odo/engine';

import { explain } from './planner.ts';
import type { Services } from './services.ts';

const ON_ROAD: Omit<RideWishes, 'quiet'> = {
  bike: 'road',
  direction: 'any',
  elevation: 'rolling',
  length: { by: 'distance', km: 40 },
  preferRoad: true,
  stop: 'none',
  surface: 'paved',
};

const NO_WAY = 'There is no way for a road bike between these points. Move them closer to a road.';

/** Cuts a line where it comes closest to each of the places in between. */
export const cutAt = ({ junctions, points }: RawRoute, places: readonly LatLon[]): RoadLines => {
  const cuts = [0];
  for (const place of places.slice(1, -1)) {
    const from = cuts.at(-1) ?? 0;
    const away = points.slice(from).map((point) => distanceBetween(point, place));
    cuts.push(from + away.indexOf(Math.min(...away)));
  }
  cuts.push(points.length - 1);
  let next = 0;
  return cuts.slice(1).map((to, index) => {
    const leg = points.slice(cuts[index], to + 1);
    const first = next;
    // Junctions come in riding order, so each leg takes those that it still finds on its way.
    for (const { lat, lon } of leg) {
      while (junctions[next]?.lat === lat && junctions[next]?.lon === lon) {
        next += 1;
      }
    }
    return { junctions: junctions.slice(first, next), points: leg };
  });
};

/** For rides that are drawn by hand: the way between places for a road bike that stays on the road. */
export const findRoadLines = async (
  { engineFor }: Services,
  { places, quiet }: RoadInput,
): Promise<RoadLines> => {
  const engine = engineFor('road', places.length === 2);
  const route = await engine({ avoid: null, waypoints: places, wishes: { ...ON_ROAD, quiet } }).catch(
    (error: unknown) => explain(error, NO_WAY),
  );
  return cutAt(route, places);
};
