import type { LatLon, LocalForecast, RideWishes, TrackPoint } from '@odo/contract';
import {
  DETOUR,
  bearingDifference,
  distanceBetween,
  estimateDuration,
  fitOf,
  isFerry,
  loopWaypoints,
  meritsOf,
  nearestOnTrack,
  outlookFor,
  random,
  removeSpurs,
  scoreLine,
  targetDistance,
  toLine,
  trackLength,
} from '@odo/engine';
import type { Line, RideOutlook, RiderModel, Taste } from '@odo/engine';

import { joinLegs } from './lines.ts';
import type { LegLine, LegWays, Via } from './valhalla.ts';

/** What the search needs from the outside, so that it can be tried without any of it. */
export type Sources = {
  readonly findLines: (places: readonly Via[]) => Promise<readonly LegLine[]>;
  /** The ways under a line, with the land beside them. */
  readonly findWays: (line: LegLine) => Promise<LegWays>;
  readonly isInLake: (place: LatLon) => Promise<boolean>;
};

export type LoopAsk = {
  /** Where to start, and every other place that the rider wants to see, in riding order. */
  readonly pins: readonly LatLon[];
  readonly wishes: RideWishes;
  readonly tastes: readonly Taste[];
  readonly rider: RiderModel;
  readonly start: number;
  readonly forecast: LocalForecast | null;
  readonly seed: number;
};

export type Hold = LatLon & {
  /** Metres along the line. */
  readonly at: number;
  /** Whether the rider asked for this place, or odo put it there. */
  readonly pinned: boolean;
};

export type FoundLoop = {
  readonly line: LegLine;
  readonly known: LegWays;
  readonly track: readonly TrackPoint[];
  /** The places that hold it, from the start to the end. */
  readonly holds: readonly Hold[];
  readonly merits: Readonly<Record<Exclude<Taste, 'wind'>, number>>;
  readonly outlook: RideOutlook | null;
  readonly cost: number;
};

const BEARING = { e: 90, n: 0, ne: 45, nw: 315, s: 180, se: 135, sw: 225, w: 270 } as const;

type Corner = LatLon & { readonly pinned: boolean };
type Shape = { readonly bearing: number; readonly clockwise: boolean; readonly places: readonly Corner[] };

const straight = (places: readonly LatLon[]): number =>
  places.reduce((sum, place, index) => sum + distanceBetween(places[index - 1] ?? place, place), 0);

/** Puts the places of the rider into a loop where each costs the shortest way around, and keeps their order. */
export const withPins = (loop: readonly Corner[], pins: readonly LatLon[]): Corner[] => {
  const places = [...loop];
  let from = 1;
  for (const pin of pins) {
    let best = from;
    let least = Number.POSITIVE_INFINITY;
    for (let index = from; index < places.length; index += 1) {
      const before = places[index - 1] ?? pin;
      const after = places[index] ?? pin;
      const extra =
        distanceBetween(before, pin) + distanceBetween(pin, after) - distanceBetween(before, after);
      if (extra < least) {
        least = extra;
        best = index;
      }
    }
    places.splice(best, 0, { ...pin, pinned: true });
    from = best + 1;
  }
  return places;
};

type Draft = {
  readonly bearing: number;
  readonly clockwise: boolean;
  readonly corners: [number, number, number];
};

/** A loop through all pins that is about `length` metres long on the road. */
const shapeOf = ({ bearing, clockwise, corners }: Draft, pins: readonly LatLon[], length: number): Shape => {
  const [start = { lat: 0, lon: 0 }, ...others] = pins;
  let size = length;
  let places: Corner[] = [];
  // The places of the rider make the loop longer, so the rest of it has to be smaller.
  for (let round = 0; round < (others.length === 0 ? 1 : 5); round += 1) {
    const loop = loopWaypoints(start, bearing, size, clockwise, corners);
    const ring = loop.map((place, index) => ({ ...place, pinned: index === 0 || index === loop.length - 1 }));
    // Which way around is for the wind to say, so the places can also come in the opposite order.
    const [shorter = []] = [others, others.toReversed()]
      .map((order) => withPins(ring, order))
      .toSorted((a, b) => straight(a) - straight(b));
    places = shorter;
    size *= Math.max(0.35, Math.min(1.5, length / DETOUR / straight(places)));
  }
  return { bearing, clockwise, places };
};

/** Metres of climbing and the like are unknown before there is a road, but the wind is not. */
const windOn = (
  track: readonly TrackPoint[],
  duration: number,
  { forecast, start }: LoopAsk,
): RideOutlook | null =>
  forecast === null
    ? null
    : outlookFor(track, [{ at: 0, ...forecast }], { distance: trackLength(track), duration, start });

/** How little the wind of a loop suits the rider. Below zero is headwind first, and home with the wind behind. */
const windCost = (outlook: RideOutlook | null, tastes: readonly Taste[]): number => {
  if (outlook === null) {
    return 0;
  }
  const homeward = Math.max(-1.5, Math.min(1.5, outlook.homeward / 8));
  return outlook.windCost / 1200 - homeward * (tastes.includes('wind') ? 1.6 : 0.15);
};

const DRAFTS = 60;
/** So many shapes are tried on the road, and what the best of them are like is looked up. */
const ROUTED = 4;
const SHOWN = 3;
/** Degrees between two shapes that set off to the same side. */
const APART = 45;

const draftsFor = (ask: LoopAsk, length: number): Shape[] => {
  const next = random(ask.seed);
  const { direction } = ask.wishes;
  const middle = direction === 'any' ? 0 : BEARING[direction];
  const spread = direction === 'any' ? 360 : 60;
  const corner = (): number => 0.65 + next() * 0.7;
  return Array.from({ length: DRAFTS }, () =>
    shapeOf(
      {
        bearing: (middle + (next() - 0.5) * spread + 360) % 360,
        clockwise: next() < 0.5,
        corners: [corner(), corner(), corner()],
      },
      ask.pins,
      length,
    ),
  );
};

/** The most promising shapes that differ from each other. */
const chooseShapes = async (
  ask: LoopAsk,
  length: number,
  isInLake: Sources['isInLake'],
): Promise<Shape[]> => {
  const seconds = estimateDuration(ask.rider, [{ from: 0, kind: 'asphalt', to: length }], length * 0.008);
  const ranked = await Promise.all(
    draftsFor(ask, length).map(async (shape) => {
      const { track } = toLine({
        junctions: [],
        points: shape.places.map(({ lat, lon }) => ({ elevation: 0, lat, lon })),
        ways: [],
      });
      const wet = await Promise.all(shape.places.map(isInLake));
      const off = Math.abs((straight(shape.places) * DETOUR) / length - 1);
      return {
        cost: windCost(windOn(track, seconds, ask), ask.tastes) + off * 4 + wet.filter(Boolean).length * 2,
        shape,
      };
    }),
  );
  const chosen: Shape[] = [];
  const apart = ask.wishes.direction === 'any' ? APART : APART / 4;
  for (const { shape } of ranked.toSorted((a, b) => a.cost - b.cost)) {
    const isNew = chosen.every(
      (other) =>
        other.clockwise !== shape.clockwise || bearingDifference(other.bearing, shape.bearing) >= apart,
    );
    if (isNew && chosen.length < ROUTED) {
      chosen.push(shape);
    }
  }
  return chosen;
};

/** Metres around a corner within which any road will do. */
const LOOSE = 400;

type Routed = { readonly line: LegLine; readonly shape: Shape };

/** Rides out to a corner and straight back are of no use to anyone, but those to a place of the rider are. */
const tidy = (legs: readonly LegLine[], shape: Shape): LegLine => {
  const { marks, raw } = joinLegs(legs.map((leg) => ({ ...leg, known: null })));
  const pinned = shape.places.flatMap(({ pinned: isPinned }, index) => (isPinned ? [marks[index] ?? 0] : []));
  const parts = pinned.slice(1).map((to, index) => {
    const from = pinned[index] ?? 0;
    const inside = legs.filter((_, leg) => (marks[leg] ?? 0) >= from && (marks[leg + 1] ?? 0) <= to);
    return removeSpurs(joinLegs(inside.map((leg) => ({ ...leg, known: null }))).raw, null).points;
  });
  return { junctions: raw.junctions, points: parts.flat() };
};

const route = async (shape: Shape, { findLines }: Sources): Promise<Routed | null> => {
  try {
    const legs = await findLines(
      shape.places.map(({ lat, lon, pinned }) => (pinned ? { lat, lon } : { lat, lon, loose: LOOSE })),
    );
    return { line: tidy(legs, shape), shape };
  } catch {
    // Another shape may have a way.
    return null;
  }
};

const lineOf = ({ points, junctions }: LegLine, ways: LegWays['ways'] | null): Line =>
  toLine({ junctions, points, ways: ways ?? points.slice(1).map(() => ({ surface: 'asphalt' })) });

/** How much each wish counts next to the length of the ride, and next to nature and quiet roads that all want. */
const WEIGHT = { asked: 2.2, unasked: { quiet: 0.7, scenery: 0.7 } } as const;

const costOf = (line: Line, known: LegWays, outlook: RideOutlook | null, ask: LoopAsk): number => {
  const merits = meritsOf(line, known.lights.length);
  const wanted = ask.tastes.reduce(
    (sum, taste) => sum + (taste === 'wind' ? 0 : (1 - merits[taste]) * WEIGHT.asked),
    0,
  );
  const always = (1 - merits.quiet) * WEIGHT.unasked.quiet + (1 - merits.scenery) * WEIGHT.unasked.scenery;
  const [start = { lat: 0, lon: 0 }] = ask.pins;
  return (
    scoreLine(line, { rider: ask.rider, seed: ask.seed, start, wishes: ask.wishes }) +
    wanted +
    always +
    windCost(outlook, ask.tastes) +
    (line.ways.some(isFerry) ? 5 : 0)
  );
};

/** Metres that a corner has to be away from its neighbours to be of any use. */
const CLEAR = 400;

const holdsOf = (places: readonly Corner[], track: readonly TrackPoint[]): Hold[] => {
  const end = trackLength(track);
  const placed = places
    .map((place, index) => {
      const last = index === places.length - 1 ? end : null;
      return { ...place, at: index === 0 ? 0 : (last ?? nearestOnTrack(track, place).at) };
    })
    .toSorted((a, b) => a.at - b.at);
  return placed.filter(
    ({ at, pinned }, index) =>
      pinned || placed.every((other, position) => position === index || Math.abs(other.at - at) > CLEAR),
  );
};

const describe = (routed: Routed, known: LegWays, ask: LoopAsk): FoundLoop => {
  const line = lineOf(routed.line, known.ways);
  const length = trackLength(line.track);
  const outlook = windOn(
    line.track,
    estimateDuration(ask.rider, [{ from: 0, kind: 'asphalt', to: length }], length * 0.008),
    ask,
  );
  return {
    cost: costOf(line, known, outlook, ask),
    holds: holdsOf(routed.shape.places, line.track),
    known,
    line: routed.line,
    merits: meritsOf(line, known.lights.length),
    outlook,
    track: line.track,
  };
};

/** Off by more than this, a loop is worth another try in the right size. */
const OFF = 0.1;

const fitOfRouted = (
  { line }: Routed,
  { pins: [start = { lat: 0, lon: 0 }], rider, seed, wishes }: LoopAsk,
): number => fitOf(lineOf(line, null), { rider, seed, start, wishes });

/** The same loop, but larger or smaller around its start. The places of the rider stay where they are. */
const resized = ({ places, ...shape }: Shape, by: number): Shape => {
  const [start] = places;
  return {
    ...shape,
    places: places.map((place) =>
      place.pinned || start === undefined
        ? place
        : {
            ...place,
            lat: start.lat + (place.lat - start.lat) * by,
            lon: start.lon + (place.lon - start.lon) * by,
          },
    ),
  };
};

/** Asks again for a loop that turned out too long or short, and keeps the better of the two. */
const fitted = async (routed: Routed, ask: LoopAsk, sources: Sources): Promise<Routed> => {
  const fit = fitOfRouted(routed, ask);
  if (Math.abs(fit - 1) <= OFF) {
    return routed;
  }
  const again = await route(resized(routed.shape, Math.max(0.5, Math.min(1.7, 1 / fit))), sources);
  return again !== null && Math.abs(fitOfRouted(again, ask) - 1) < Math.abs(fit - 1) ? again : routed;
};

export class NoLoopError extends Error {
  public override readonly name = 'NoLoopError';
}

/** The best loops for this rider, day and wind, the best first. */
export const findLoops = async (ask: LoopAsk, sources: Sources): Promise<FoundLoop[]> => {
  const length = targetDistance(ask.wishes, ask.rider);
  const shapes = await chooseShapes(ask, length, sources.isInLake);
  const tried = await Promise.all(shapes.map(async (shape) => route(shape, sources)));
  const promising = tried
    .flatMap((routed) => (routed === null || routed.line.points.length < 10 ? [] : [routed]))
    .toSorted((a, b) => Math.abs(fitOfRouted(a, ask) - 1) - Math.abs(fitOfRouted(b, ask) - 1))
    .slice(0, SHOWN);
  const found = await Promise.all(
    promising.map(async (routed) => {
      const best = await fitted(routed, ask, sources);
      try {
        return describe(best, await sources.findWays(best.line), ask);
      } catch {
        // Better a loop that is a surprise than none.
        return describe(best, { lights: [], ways: best.line.points.slice(1).map(() => ({})) }, ask);
      }
    }),
  );
  if (found.length === 0) {
    throw new NoLoopError('odo found no loop here. Try another length, or start closer to a road.');
  }
  return found.toSorted((a, b) => a.cost - b.cost);
};
