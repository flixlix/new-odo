import type { LatLon, TrackPoint } from '@odo/contract';

const EARTH_RADIUS = 6_371_008.8;
const FULL_TURN = 360;
const HALF_TURN = 180;
const radians = (degrees: number): number => (degrees * Math.PI) / HALF_TURN;
const degrees = (value: number): number => (value * HALF_TURN) / Math.PI;

export const normalizeBearing = (bearing: number): number => ((bearing % FULL_TURN) + FULL_TURN) % FULL_TURN;

export const distanceBetween = (a: LatLon, b: LatLon): number => {
  const dLat = radians(b.lat - a.lat);
  const dLon = radians(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
};

export const bearingBetween = (a: LatLon, b: LatLon): number => {
  const dLon = radians(b.lon - a.lon);
  const y = Math.sin(dLon) * Math.cos(radians(b.lat));
  const x =
    Math.cos(radians(a.lat)) * Math.sin(radians(b.lat)) -
    Math.sin(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.cos(dLon);
  return normalizeBearing(degrees(Math.atan2(y, x)));
};

export const destination = (from: LatLon, bearing: number, distance: number): LatLon => {
  const angular = distance / EARTH_RADIUS;
  const lat = radians(from.lat);
  const lat2 = Math.asin(
    Math.sin(lat) * Math.cos(angular) + Math.cos(lat) * Math.sin(angular) * Math.cos(radians(bearing)),
  );
  const lon2 =
    radians(from.lon) +
    Math.atan2(
      Math.sin(radians(bearing)) * Math.sin(angular) * Math.cos(lat),
      Math.cos(angular) - Math.sin(lat) * Math.sin(lat2),
    );
  return { lat: degrees(lat2), lon: ((degrees(lon2) + 540) % FULL_TURN) - HALF_TURN };
};

/** The smallest angle between two bearings, 0 to 180. */
export const bearingDifference = (a: number, b: number): number => {
  const difference = Math.abs(normalizeBearing(a) - normalizeBearing(b));
  return Math.min(difference, FULL_TURN - difference);
};

export const toLatLon = (point: TrackPoint): LatLon => ({ lat: point[1], lon: point[0] });

const at = (track: readonly TrackPoint[], index: number): TrackPoint => {
  const point = track[Math.max(0, Math.min(track.length - 1, index))];
  if (point === undefined) {
    throw new RangeError('A track needs at least one point');
  }
  return point;
};

export const trackLength = (track: readonly TrackPoint[]): number => at(track, track.length - 1)[3];

const mix = (a: number, b: number, share: number): number => a + (b - a) * share;

/** The point `distance` metres along the track, interpolated between its neighbours. */
export const pointAt = (track: readonly TrackPoint[], distance: number): TrackPoint => {
  let low = 0;
  let high = track.length - 1;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (at(track, middle)[3] <= distance) {
      low = middle;
    } else {
      high = middle;
    }
  }
  const a = at(track, low);
  const b = at(track, high);
  const length = b[3] - a[3];
  const share = length > 0 ? Math.max(0, Math.min(1, (distance - a[3]) / length)) : 0;
  return [mix(a[0], b[0], share), mix(a[1], b[1], share), mix(a[2], b[2], share), mix(a[3], b[3], share)];
};

/** The part of the track between two distances, with exact end points. */
export const sliceTrack = (track: readonly TrackPoint[], from: number, to: number): TrackPoint[] => [
  pointAt(track, from),
  ...track.filter((point) => point[3] > from && point[3] < to),
  pointAt(track, to),
];

export type Nearest = { readonly at: number; readonly offset: number };

/** Where on the track a position is closest: metres from the start, and metres away from the line. */
export const nearestOnTrack = (track: readonly TrackPoint[], position: LatLon): Nearest => {
  const metresPerDegree = (Math.PI * EARTH_RADIUS) / HALF_TURN;
  const lonScale = metresPerDegree * Math.cos(radians(position.lat));
  let best: Nearest = { at: at(track, 0)[3], offset: distanceBetween(toLatLon(at(track, 0)), position) };
  for (let index = 1; index < track.length; index += 1) {
    const a = at(track, index - 1);
    const b = at(track, index);
    const ax = (a[0] - position.lon) * lonScale;
    const ay = (a[1] - position.lat) * metresPerDegree;
    const dx = (b[0] - a[0]) * lonScale;
    const dy = (b[1] - a[1]) * metresPerDegree;
    const square = dx * dx + dy * dy;
    const share = square > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / square)) : 0;
    const offset = Math.hypot(ax + dx * share, ay + dy * share);
    if (offset < best.offset) {
      best = { at: mix(a[3], b[3], share), offset };
    }
  }
  return best;
};

export const bounds = (track: readonly TrackPoint[]): [number, number, number, number] => {
  const lons = track.map((point) => point[0]);
  const lats = track.map((point) => point[1]);
  return [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)];
};
