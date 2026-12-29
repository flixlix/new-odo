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
  overlapShare,
  pointAt,
  random,
  removeSpurs,
  scoreLine,
  targetDistance,
  toLatLon,
  toLine,
  trackLength,
} from '@odo/engine';
import type { Line, RideOutlook, RiderModel, Taste } from '@odo/engine';

import { betterPlace, landCost } from './aim.ts';
import type { LandAt } from './aim.ts';
import { looseShare } from './gravel.ts';
import { joinLegs } from './lines.ts';
import type { LegLine, LegWays, Via } from './valhalla.ts';

/** What the search needs from the outside, so that it can be tried without any of it. */
export type Sources = {
  readonly findLines: (places: readonly Via[]) => Promise<readonly LegLine[]>;
  /** The ways under a line, with the land beside them. */
  readonly findWays: (line: LegLine) => Promise<LegWays>;
  /** What lies around a place, before there is a road to it. */
  readonly landAt: LandAt;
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
  return outlook.windCost / 1200 - homeward * (tastes.includes('wind') ? 1 : 0.15);
};

const DRAFTS = 120;
/** So many shapes are tried on the road, and what the best of them are like is looked up. */
const ROUTED = 5;
const COMPARED = 5;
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

/** Only some loops pass by the water or through woods, so for those who want that it comes before the wind. */
const PLACES: ReadonlySet<Taste> = new Set(['shade', 'water']);

/** Where the rider would like to be. Gravel is not on the map before there is a road, but it is mostly in the woods. */
const landscapeOf = ({ tastes, wishes }: LoopAsk): readonly Taste[] =>
  wishes.surface === 'unpaved' ? [...tastes, 'shade'] : tastes;

type Rated = { readonly shape: Shape; readonly cost: number };

const reversed = (shape: Shape): Shape => ({
  ...shape,
  clockwise: !shape.clockwise,
  places: shape.places.toReversed(),
});

/** What a shape is worth on this day, in the direction that is better for the wind. */
const rate = async (shape: Shape, ask: LoopAsk, length: number, landAt: LandAt): Promise<Rated> => {
  const seconds = estimateDuration(ask.rider, [{ from: 0, kind: 'asphalt', to: length }], length * 0.008);
  const [best = { shape, wind: 0 }] = [shape, reversed(shape)]
    .map((way) => {
      const { track } = toLine({
        junctions: [],
        points: way.places.map(({ lat, lon }) => ({ elevation: 0, lat, lon })),
        ways: [],
      });
      return { shape: way, wind: windCost(windOn(track, seconds, ask), ask.tastes) };
    })
    .toSorted((one, other) => one.wind - other.wind);
  const corners = await Promise.all(shape.places.map(landAt));
  const off = Math.abs((straight(shape.places) * DETOUR) / length - 1);
  return {
    cost:
      best.wind +
      (await landCost(shape.places, landscapeOf(ask), landAt)) +
      off * 4 +
      corners.filter(({ lake }) => lake).length * 2,
    shape: best.shape,
  };
};

const byCost = (one: Rated, other: Rated): number => one.cost - other.cost;

/** The same shape with its corners where the rider would like to be. */
const aim = async (shape: Shape, tastes: readonly Taste[], landAt: LandAt): Promise<Shape> => ({
  ...shape,
  places: await Promise.all(
    shape.places.map(async (place) =>
      place.pinned ? place : { ...(await betterPlace(place, tastes, landAt)), pinned: false },
    ),
  ),
});

/** The best few of the drafts are worth a closer look at where their corners are. */
const CLOSER = 24;

/** The most promising shapes that differ from each other. */
const chooseShapes = async (ask: LoopAsk, length: number, landAt: LandAt): Promise<Shape[]> => {
  const drafts = await Promise.all(
    draftsFor(ask, length).map(async (shape) => rate(shape, ask, length, landAt)),
  );
  const aimed = await Promise.all(
    drafts
      .toSorted(byCost)
      .slice(0, CLOSER)
      .map(async ({ shape }) => rate(await aim(shape, landscapeOf(ask), landAt), ask, length, landAt)),
  );
  const chosen: Shape[] = [];
  // The lake may lie on one side only, and then all of them should go there.
  const spread = landscapeOf(ask).some((taste) => PLACES.has(taste)) ? APART / 2 : APART;
  const apart = ask.wishes.direction === 'any' ? spread : APART / 4;
  for (const { shape } of [...aimed, ...drafts].toSorted(byCost)) {
    const isNew = chosen.every((other) => bearingDifference(other.bearing, shape.bearing) >= apart);
    if (isNew && chosen.length < ROUTED) {
      chosen.push(shape);
    }
  }
  return chosen;
};

/** Metres around a corner within which any road will do. */
const LOOSE = 400;

type Routed = { readonly line: LegLine; readonly shape: Shape };

/** Metres between two lines that are still the same road, or the cycle path beside it. */
const BESIDE = 25;
const STRIDE = 40;

/** How far, on both sides of a corner, a ride comes back the way it went. */
const stubAt = (
  track: readonly TrackPoint[],
  corner: number,
): { readonly from: number; readonly to: number } => {
  const end = trackLength(track);
  let stub = { from: corner, to: corner };
  for (let out = STRIDE; corner - out >= 0; out += STRIDE) {
    const place = toLatLon(pointAt(track, corner - out));
    // One side of the road is longer than the other after a while, so the way back is searched for.
    const next = stub.to + STRIDE;
    const [back] = [next - STRIDE / 2, next, next + STRIDE / 2]
      .filter((at) => at <= end)
      .map((at) => ({ at, off: distanceBetween(place, toLatLon(pointAt(track, at))) }))
      .toSorted((a, b) => a.off - b.off);
    if (back === undefined || back.off > BESIDE) {
      return stub;
    }
    stub = { from: corner - out, to: back.at };
  }
  return stub;
};

/** Leaves out the way to a corner and straight back, which is of no use to anyone. */
const withoutStub = (line: LegLine, corner: number): LegLine => {
  const { track } = toLine({ ...line, ways: [] });
  const { from, to } = stubAt(track, corner);
  let walked = 0;
  return to - from < 3 * STRIDE
    ? line
    : {
        ...line,
        points: line.points.filter((point, index) => {
          walked += distanceBetween(line.points[index - 1] ?? point, point);
          return walked <= from || walked >= to;
        }),
      };
};

/** Takes out what is ridden for a corner only. Ways to a place of the rider stay, wherever they lead. */
const tidy = (legs: readonly LegLine[], shape: Shape): LegLine => {
  const parts: LegLine[][] = [];
  for (const [index, leg] of legs.entries()) {
    if (index === 0 || shape.places[index]?.pinned === true) {
      parts.push([]);
    }
    parts.at(-1)?.push(leg);
  }
  return {
    junctions: legs.flatMap(({ junctions }) => junctions),
    points: parts.flatMap((part) => {
      const { marks, raw } = joinLegs(part.map((leg) => ({ ...leg, known: null })));
      // From the last to the first, so that the marks before stay true.
      const line = marks.slice(1, -1).toReversed().reduce<LegLine>(withoutStub, raw);
      return removeSpurs({ ...raw, points: line.points, ways: [] }, null).points;
    }),
  };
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

/** So much of what was asked for is plenty. A ride that is all woods or all shore does not exist. */
const PLENTY = {
  cycleways: 0.6,
  flow: 1,
  gravel: 0.4,
  quiet: 1,
  scenery: 0.8,
  shade: 0.3,
  water: 0.5,
} as const;

/** How much each wish counts next to the length of the ride, and next to nature and quiet roads that all want. */
const WEIGHT = { asked: 3, place: 4.5, unasked: { quiet: 0.7, scenery: 0.7 } } as const;

/** How much the same road out and back counts, on top of what any ride loses for it. */
const TWICE = 6;

const costOf = (line: Line, known: LegWays, outlook: RideOutlook | null, ask: LoopAsk): number => {
  const merits = meritsOf(line, known.lights.length);
  const wanted = ask.tastes.reduce(
    (sum, taste) =>
      sum +
      (taste === 'wind'
        ? 0
        : (1 - Math.min(1, merits[taste] / PLENTY[taste])) *
          (PLACES.has(taste) ? WEIGHT.place : WEIGHT.asked)),
    0,
  );
  const gravel =
    ask.wishes.surface === 'unpaved' ? (1 - Math.min(1, looseShare(line) / PLENTY.gravel)) * WEIGHT.asked : 0;
  const always = (1 - merits.quiet) * WEIGHT.unasked.quiet + (1 - merits.scenery) * WEIGHT.unasked.scenery;
  const [start = { lat: 0, lon: 0 }] = ask.pins;
  return (
    scoreLine(line, { rider: ask.rider, seed: ask.seed, start, wishes: ask.wishes }) +
    wanted +
    gravel +
    always +
    windCost(outlook, ask.tastes) +
    overlapShare(line.track) * TWICE +
    (line.ways.some(isFerry) ? 12 : 0)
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
  const other = resized(routed.shape, Math.max(0.5, Math.min(1.7, 1 / fit)));
  const again = await route(await aim(other, landscapeOf(ask), sources.landAt), sources);
  return again !== null && Math.abs(fitOfRouted(again, ask) - 1) < Math.abs(fit - 1) ? again : routed;
};

export class NoLoopError extends Error {
  public override readonly name = 'NoLoopError';
}

/** The best loops for this rider, day and wind, the best first. */
export const findLoops = async (ask: LoopAsk, sources: Sources): Promise<FoundLoop[]> => {
  const length = targetDistance(ask.wishes, ask.rider);
  const shapes = await chooseShapes(ask, length, sources.landAt);
  const tried = await Promise.all(shapes.map(async (shape) => route(shape, sources)));
  const promising = tried
    .flatMap((routed) => (routed === null || routed.line.points.length < 10 ? [] : [routed]))
    .toSorted((a, b) => Math.abs(fitOfRouted(a, ask) - 1) - Math.abs(fitOfRouted(b, ask) - 1))
    .slice(0, COMPARED);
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
  return found.toSorted((a, b) => a.cost - b.cost).slice(0, SHOWN);
};
