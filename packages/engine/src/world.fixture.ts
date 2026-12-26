import type { LatLon } from '@odo/contract';

import type { RouteEngine } from './generate.ts';
import { distanceBetween } from './geo.ts';
import type { RawRoute, WayTags } from './raw-route.ts';

/** A made-up landscape: a ridge every few kilometres, and gravel west of the start. */
export const elevationAt = (place: LatLon): number =>
  400 + 60 * Math.sin(place.lat * 220) + 45 * Math.cos(place.lon * 160);

export const START: LatLon = { lat: 47.8528, lon: 9.0116 };

const tagsAt = (place: LatLon): WayTags => {
  if (distanceBetween(place, START) < 1500) {
    return { highway: 'residential', surface: 'asphalt' };
  }
  return place.lon < START.lon
    ? { highway: 'track', surface: 'gravel', estimated_forest_class: '5' }
    : { highway: 'cycleway', surface: 'asphalt' };
};

/** Straight lines between waypoints, with a point every hundred metres or so. */
export const worldEngine: RouteEngine = async ({ waypoints }) => {
  const points: { lat: number; lon: number; elevation: number }[] = [];
  for (const [index, to] of waypoints.entries()) {
    const from = waypoints[index - 1];
    if (from !== undefined) {
      const steps = Math.max(1, Math.round(distanceBetween(from, to) / 100));
      for (let step = index === 1 ? 0 : 1; step <= steps; step += 1) {
        const share = step / steps;
        const place = {
          lat: from.lat + (to.lat - from.lat) * share + Math.sin(share * Math.PI * 4) * 0.004,
          lon: from.lon + (to.lon - from.lon) * share,
        };
        points.push({ ...place, elevation: elevationAt(place) });
      }
    }
  }
  const route: RawRoute = { junctions: [], points, ways: points.slice(1).map(tagsAt) };
  return route;
};
