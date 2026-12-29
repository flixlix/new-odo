import type { LatLon, Light, LightSpan, RideLight, TrackPoint } from '@odo/contract';

import { pointAt } from './geo.ts';
import { mapWidth, onMap } from './mercator.ts';
import { sharesOf } from './ways.ts';
import { timeAt } from './weather.ts';
import type { Moving } from './weather.ts';

/** The height in metres of something at a place on the square map, both ways from 0 to 1. */
export type HeightOnMap = (x: number, y: number) => number;

/** What can stand between a rider and the sun. */
export type Land = {
  /** Above the sea. */
  readonly ground: HeightOnMap;
  /** Above the ground, and 0 where there is nothing. */
  readonly trees: HeightOnMap;
  readonly houses: HeightOnMap;
};

const DAY = 86_400_000;
const NOON_2000 = Date.UTC(2000, 0, 1, 12);

const radians = (degrees: number): number => (degrees * Math.PI) / 180;
const degrees = (value: number): number => (value * 180) / Math.PI;

/**
 * Where the sun stands, in degrees above the horizon and clockwise from north. The low precision formula of the
 * Astronomical Almanac, which is right to a few hundredths of a degree.
 */
export const sunAt = (
  { lat, lon }: LatLon,
  time: number,
): { readonly altitude: number; readonly bearing: number } => {
  const days = (time - NOON_2000) / DAY;
  const anomaly = radians(357.528 + 0.9856003 * days);
  const longitude = radians(
    280.46 + 0.9856474 * days + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly),
  );
  const tilt = radians(23.439 - 0.0000004 * days);
  const declination = Math.asin(Math.sin(tilt) * Math.sin(longitude));
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude));
  const turn = radians(280.46061837 + 360.98564736629 * days + lon) - ascension;
  const [north, up] = [Math.sin(radians(lat)), Math.cos(radians(lat))];
  const altitude = Math.asin(north * Math.sin(declination) + up * Math.cos(declination) * Math.cos(turn));
  const bearing = Math.atan2(
    -Math.cos(declination) * Math.sin(turn),
    up * Math.sin(declination) - north * Math.cos(declination) * Math.cos(turn),
  );
  return { altitude: degrees(altitude), bearing: (degrees(bearing) + 360) % 360 };
};

/** The sun is up until its upper edge is gone, and the air bends its light a little around the horizon. */
const SUNSET = -0.833;
/** Degrees. Below this a shadow has no end, so the sun counts as standing here. */
const LOWEST = 0.5;

/** A rider at one point of the ride, looking at the sun. */
export type Look = {
  readonly at: number;
  readonly x: number;
  readonly y: number;
  /** How far a metre towards the sun is on the square map. */
  readonly dx: number;
  readonly dy: number;
  /** Metres that the line to the sun rises over a metre, or `null` when the sun is down. */
  readonly rise: number | null;
};

/** Metres between one look and the next. A long ride gets by with fewer. */
const STEP = 10;
const MOST_LOOKS = 5000;

export const looksAlong = (track: readonly TrackPoint[], moving: Moving): Look[] => {
  const count = Math.max(1, Math.round(moving.distance / Math.max(STEP, moving.distance / MOST_LOOKS)));
  return Array.from({ length: count }, (_, index) => {
    const at = (moving.distance * (index + 0.5)) / count;
    const [lon, lat] = pointAt(track, at);
    const { altitude, bearing } = sunAt({ lat, lon }, timeAt(moving, at));
    const metre = 1 / mapWidth(lat);
    return {
      ...onMap({ lat, lon }),
      at,
      dx: Math.sin(radians(bearing)) * metre,
      dy: -Math.cos(radians(bearing)) * metre,
      rise: altitude < SUNSET ? null : Math.tan(radians(Math.max(LOWEST, altitude))),
    };
  });
};

/** Metres above the road at which the sun has to reach a rider. */
const EYES = 1.2;
/** Trees at least this high reach over the road below them. */
const OVERHEAD = 4;
/** Low bushes and noise in the data. */
const BUSH = 1.5;
/** How far away trees and houses can be, and mountains. */
export const NEAR = 200;
export const FAR = 5000;
/** Higher than any tree, most houses, and what a mountain adds within reach. */
const TALLEST = 60;
const MOUNTAIN = 1500;
const NEAR_STEP = 2;
const FAR_STEP = 50;

const isShaded = ({ x, y, dx, dy }: Look, rise: number, { ground, trees, houses }: Land): boolean => {
  if (trees(x, y) >= OVERHEAD) {
    return true;
  }
  const eyes = ground(x, y) + EYES;
  for (let away = NEAR_STEP; away <= NEAR && away * rise < TALLEST; away += NEAR_STEP) {
    const [east, south] = [x + dx * away, y + dy * away];
    const height = Math.max(trees(east, south), houses(east, south));
    if (height > BUSH && ground(east, south) + height > eyes + away * rise) {
      return true;
    }
  }
  for (let away = NEAR; away <= FAR && away * rise < MOUNTAIN; away += FAR_STEP) {
    if (ground(x + dx * away, y + dy * away) > eyes + away * rise) {
      return true;
    }
  }
  return false;
};

const lightAt = (look: Look, land: Land): Light => {
  if (look.rise === null) {
    return 'dark';
  }
  return isShaded(look, look.rise, land) ? 'shade' : 'sun';
};

/** Joins pieces of equal length to spans of one kind. */
const joined = (lights: readonly Light[], distance: number): LightSpan[] => {
  const spans: LightSpan[] = [];
  for (const [index, kind] of lights.entries()) {
    const last = spans.at(-1);
    const to = distance * ((index + 1) / lights.length);
    if (last?.kind === kind) {
      spans[spans.length - 1] = { ...last, to };
    } else {
      spans.push({ from: last?.to ?? 0, kind, to });
    }
  }
  return spans;
};

/** The whole ride in this many parts is as much as a small map can show. */
const PARTS = 120;

const most = (lights: readonly Light[]): Light => {
  const count = (kind: Light): number => lights.filter((light) => light === kind).length;
  const kinds: readonly Light[] = ['sun', 'shade', 'dark'];
  return kinds.reduce((best, kind) => (count(kind) > count(best) ? kind : best), 'sun');
};

/** Shadows change every few metres, so a small map shows what there is more of in each part. */
const inParts = (lights: readonly Light[]): Light[] => {
  const parts = Math.min(PARTS, lights.length);
  return Array.from({ length: parts }, (_, index) =>
    most(
      lights.slice(
        Math.floor((index * lights.length) / parts),
        Math.floor(((index + 1) * lights.length) / parts),
      ),
    ),
  );
};

/** To the nearest twentieth, as the heights of trees and houses are not known any better. */
const roughly = (share: number): string => `about ${Math.round(share * 20) * 5}%`;

const describe = (spans: readonly LightSpan[]): string => {
  const shares = sharesOf(spans);
  const shareOf = (light: Light): number => shares.find(({ kind }) => kind === light)?.share ?? 0;
  const [shade, dark] = [shareOf('shade'), shareOf('dark')];
  if (dark > 0.975) {
    return 'The sun is down for this ride.';
  }
  const evening = dark < 0.025 ? '' : `, and ${roughly(dark)} is without daylight`;
  if (shade < 0.025) {
    return `Hardly any shade on this ride${evening}.`;
  }
  const amount = roughly(shade);
  return `${amount.charAt(0).toUpperCase()}${amount.slice(1)} of this ride is in the shade when the sky is clear${evening}. Estimated from trees, houses and hills.`;
};

/** Where on a ride the sun gets through, going by where it stands when the rider passes. */
export const describeLight = (looks: readonly Look[], land: Land, moving: Moving): RideLight => {
  const lights = looks.map((look) => lightAt(look, land));
  const spans = joined(lights, moving.distance);
  return {
    overview: joined(inParts(lights), moving.distance),
    spans,
    startTime: new Date(moving.start).toISOString(),
    text: describe(spans),
  };
};
