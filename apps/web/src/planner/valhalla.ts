import type { LatLon, RideWishes } from '@odo/contract';
import { decodeLine, distanceBetween, encodeLine } from '@odo/engine';
import type { Junction, RawRoute, WayTags } from '@odo/engine';
import { z } from 'zod';

import { ApiFailureError } from '#web/lib/api.ts';

import { createBudget } from './budget.ts';

/** The routing server of the German OpenStreetMap association. It answers browsers, in a fraction of a second. */
const VALHALLA = 'https://valhalla1.openstreetmap.de';
const TIMEOUT = 15_000;

const budget = createBudget(8, 1050);

export type Point = RawRoute['points'][number];

/** The line between two points, before anybody knows what it is like to ride. */
export type LegLine = { readonly points: readonly Point[]; readonly junctions: readonly Junction[] };

/** What lies under each piece of a line, and the traffic lights on it. */
export type LegWays = { readonly ways: readonly WayTags[]; readonly lights: readonly LatLon[] };

export type Costing = {
  readonly bicycle_type: 'City' | 'Cross' | 'Hybrid' | 'Mountain' | 'Road';
  readonly use_roads: number;
  readonly use_hills: number;
  readonly avoid_bad_surfaces: number;
  /** From 0 to 1, how gladly the ride goes on a boat. */
  readonly use_ferry?: number;
};

export type RoadTaste = Pick<RideWishes, 'elevation' | 'quiet' | 'surface'>;

const BIKES = { city: 'City', ebike: 'Hybrid', gravel: 'Cross', mountain: 'Mountain', road: 'Road' } as const;
const HILLS = { flat: 0.1, hilly: 0.8, max: 1, rolling: 0.5 } as const;
const PAVED = { mixed: 0.25, paved: 0.9, unpaved: 0 } as const;

/** Any other bike stays on tarmac, however little it is told to mind gravel. */
const OFF_ROAD = { bicycle_type: 'Mountain', use_roads: 0 } as const;

export const costingFor = (bike: keyof typeof BIKES, { elevation, quiet, surface }: RoadTaste): Costing => ({
  avoid_bad_surfaces: PAVED[surface],
  bicycle_type: BIKES[bike],
  use_hills: HILLS[elevation],
  use_roads: quiet ? 0.1 : 0.5,
  ...(surface === 'unpaved' ? OFF_ROAD : {}),
});

const Leg = z.object({
  elevation: z.array(z.number().nullable()).optional(),
  elevation_interval: z.number().optional(),
  maneuvers: z.array(
    z.object({
      begin_shape_index: z.number(),
      roundabout_exit_count: z.number().optional(),
      type: z.number(),
    }),
  ),
  shape: z.string(),
});
const Trip = z.object({ trip: z.object({ legs: z.array(Leg).min(1) }) });
const Trips = Trip.extend({ alternates: z.array(Trip).default([]) });
const Failure = z.object({ error: z.string(), error_code: z.number() });

/** No road near a point, or none between two of them. Asking again changes nothing. */
const NO_WAY = new Set([171, 442]);

const ask = async <Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  body: object,
  urgent: boolean,
): Promise<z.output<Schema>> =>
  budget(urgent, async () => {
    // Without a type of its own, or the browser would have to ask for permission first.
    const response = await fetch(`${VALHALLA}${path}`, {
      body: JSON.stringify(body),
      credentials: 'omit',
      method: 'POST',
      signal: AbortSignal.timeout(TIMEOUT),
    }).catch(() => null);
    const answer: unknown = await response?.json().catch(() => null);
    const parsed = schema.safeParse(answer);
    if (parsed.success) {
      return parsed.data;
    }
    const failure = Failure.safeParse(answer);
    throw failure.success && NO_WAY.has(failure.data.error_code)
      ? new ApiFailureError('no_route', 'There is no way for a bike to this point. Move it closer to a road.')
      : new ApiFailureError('upstream', 'The routing server is not answering. Try again in a moment.');
  });

/** Heights come evenly spaced along the line, not one for each of its points. */
const withHeights = (line: readonly LatLon[], heights: readonly (number | null)[], step: number): Point[] => {
  let walked = 0;
  let previous: LatLon | undefined;
  return line.map((place) => {
    walked += previous === undefined ? 0 : distanceBetween(previous, place);
    previous = place;
    const at = Math.min(Math.max(0, heights.length - 1), walked / step);
    const low = heights[Math.floor(at)] ?? 0;
    const high = heights[Math.ceil(at)] ?? low;
    return { ...place, elevation: low + (high - low) * (at % 1) };
  });
};

/** Straight on, merging, and leaving a roundabout, whose exit was already said on the way in. */
const NO_DECISION = new Set([22, 25, 27]);
/** The first eight are for starting, arriving, and roads that only change their name. */
const isDecision = (type: number): boolean => type > 8 && !NO_DECISION.has(type);
const ROUNDABOUT = 26;

const lineOf = ({
  elevation = [],
  elevation_interval: step = 30,
  maneuvers,
  shape,
}: z.infer<typeof Leg>): LegLine => {
  const points = withHeights(decodeLine(shape), elevation, step);
  return {
    junctions: maneuvers.flatMap(({ begin_shape_index: index, roundabout_exit_count: exit, type }) => {
      const point = points[index];
      return point === undefined || !isDecision(type)
        ? []
        : [{ exit: type === ROUNDABOUT ? (exit ?? null) : null, lat: point.lat, lon: point.lon }];
    }),
    points,
  };
};

export type Via = LatLon & {
  /** Metres around the point within which any road will do, for points that nobody set by hand. */
  readonly loose?: number;
};

/** The best line between two places, and up to two others. */
export const findAlternates = async (
  from: Via,
  to: Via,
  costing: Costing,
): Promise<[LegLine, ...LegLine[]]> => {
  const { alternates, trip } = await ask(
    '/route',
    Trips,
    {
      alternates: 2,
      costing: 'bicycle',
      costing_options: { bicycle: costing },
      directions_type: 'maneuvers',
      elevation_interval: 30,
      locations: [from, to].map(({ lat, lon }) => ({ lat, lon })),
    },
    true,
  );
  const [first, ...others] = [trip, ...alternates.map((other) => other.trip)].flatMap(({ legs }) =>
    legs.slice(0, 1).map(lineOf),
  );
  if (first === undefined) {
    throw new ApiFailureError('upstream', 'The routing server lost its way. Try again in a moment.');
  }
  return [first, ...others];
};

/** One line for each pair of neighbours. */
export const findLines = async (places: readonly Via[], costing: Costing): Promise<LegLine[]> => {
  const { trip } = await ask(
    '/route',
    Trip,
    {
      costing: 'bicycle',
      costing_options: { bicycle: costing },
      directions_type: 'maneuvers',
      elevation_interval: 30,
      locations: places.map(({ lat, lon, loose }) =>
        loose === undefined
          ? { lat, lon }
          : { lat, lon, radius: loose, rank_candidates: false, type: 'break_through' },
      ),
    },
    true,
  );
  if (trip.legs.length !== places.length - 1) {
    throw new ApiFailureError('upstream', 'The routing server lost its way. Try again in a moment.');
  }
  return trip.legs.map(lineOf);
};

/** The roads under a line that came from elsewhere, such as a file. */
export const followLine = async (line: readonly LatLon[]): Promise<LegLine> => {
  const { trip } = await ask(
    '/trace_route',
    Trip,
    {
      costing: 'bicycle',
      directions_type: 'maneuvers',
      elevation_interval: 30,
      encoded_polyline: encodeLine(line),
      shape_match: 'map_snap',
    },
    true,
  );
  const legs = trip.legs.map(lineOf);
  return {
    junctions: legs.flatMap(({ junctions }) => junctions),
    points: legs.flatMap(({ points }) => points),
  };
};

const Heights = z.object({ height: z.array(z.number().nullable()) });

export const findHeights = async (line: readonly LatLon[]): Promise<Point[]> => {
  const { height } = await ask('/height', Heights, { encoded_polyline: encodeLine(line) }, true);
  return line.map((place, index) => ({ ...place, elevation: height[index] ?? 0 }));
};

const Edge = z.object({
  begin_shape_index: z.number(),
  bicycle_network: z.number().optional(),
  cycle_lane: z.string().optional(),
  end_node: z.object({ traffic_signal: z.boolean().optional() }).optional(),
  end_shape_index: z.number(),
  road_class: z.string().optional(),
  speed_limit: z.union([z.number(), z.string()]).optional(),
  surface: z.string().optional(),
  use: z.string().optional(),
});
export type Edge = z.infer<typeof Edge>;
const Trace = z.object({ edges: z.array(Edge).min(1), shape: z.string() });

const ATTRIBUTES = [
  'edge.begin_shape_index',
  'edge.bicycle_network',
  'edge.cycle_lane',
  'edge.end_shape_index',
  'edge.road_class',
  'edge.speed_limit',
  'edge.surface',
  'edge.use',
  'node.traffic_signal',
  'shape',
];

const SURFACES: Readonly<Record<string, string>> = {
  compacted: 'compacted',
  dirt: 'dirt',
  gravel: 'gravel',
  impassable: 'rock',
  path: 'ground',
  paved: 'paved',
  paved_rough: 'sett',
  paved_smooth: 'asphalt',
};

const USES: Readonly<Record<string, string>> = {
  alley: 'service',
  bridleway: 'bridleway',
  cycleway: 'cycleway',
  driveway: 'service',
  footway: 'footway',
  living_street: 'living_street',
  mountain_bike: 'path',
  parking_aisle: 'service',
  path: 'path',
  pedestrian: 'pedestrian',
  service_road: 'service',
  sidewalk: 'footway',
  steps: 'steps',
  track: 'track',
};

const lanesOf = (use: string | undefined, forBikes: boolean, lane: string): WayTags => {
  if (use === 'cycle_street') {
    return { cyclestreet: 'yes' };
  }
  if (forBikes) {
    return lane === 'none' ? {} : { bicycle: 'designated' };
  }
  const beside = { dedicated: 'lane', separated: 'track' }[lane];
  return beside === undefined ? {} : { cycleway: beside };
};

/** Says in the words of OpenStreetMap, which the rest of odo reads, what Valhalla says in its own. */
export const tagsOf = (edge: Edge): WayTags => {
  if (edge.use === 'ferry') {
    return { route: 'ferry' };
  }
  const {
    cycle_lane: lane = 'none',
    road_class: road = 'unclassified',
    speed_limit: limit,
    surface = '',
  } = edge;
  const own = edge.use === 'cycle_street' ? 'residential' : USES[edge.use ?? ''];
  return {
    highway: own ?? (road === 'service_other' ? 'service' : road),
    ...(SURFACES[surface] === undefined ? {} : { surface: SURFACES[surface] }),
    ...lanesOf(edge.use, own === 'path' || own === 'footway', lane),
    ...(typeof limit === 'number' ? { maxspeed: String(limit) } : {}),
    ...((edge.bicycle_network ?? 0) > 0 ? { route_bicycle: 'yes' } : {}),
  };
};

/** One crossing has a light for each of its lanes. */
const ONE_CROSSING = 45;

const lightsOf = (edges: readonly Edge[], shape: readonly LatLon[]): LatLon[] => {
  const lights: LatLon[] = [];
  for (const { end_node: node, end_shape_index: index } of edges) {
    const place = shape[index];
    const last = lights.at(-1);
    if (
      node?.traffic_signal === true &&
      place !== undefined &&
      (last === undefined || distanceBetween(last, place) > ONE_CROSSING)
    ) {
      lights.push(place);
    }
  }
  return lights;
};

const walk = (line: readonly LatLon[]): number[] => {
  let walked = 0;
  return line.map((place, index) => {
    const previous = line[index - 1];
    walked += previous === undefined ? 0 : distanceBetween(previous, place);
    return walked;
  });
};

const UNKNOWN: WayTags = {};

/** The matched line runs beside the one that was asked about, so pieces are paired by how far along they are. */
export const waysAlong = (
  line: readonly LatLon[],
  shape: readonly LatLon[],
  edges: readonly Edge[],
): WayTags[] => {
  const along = walk(line);
  const matched = walk(shape);
  const length = along.at(-1) ?? 0;
  const found = matched.at(-1) ?? 0;
  if (length === 0 || Math.abs(found - length) > Math.max(60, length * 0.04)) {
    return line.slice(1).map(() => UNKNOWN);
  }
  const tags = edges.map(tagsOf);
  let index = 0;
  return line.slice(1).map((_, piece) => {
    const middle = (((along[piece] ?? 0) + (along[piece + 1] ?? 0)) / 2) * (found / length);
    while (index < edges.length - 1 && (matched[edges[index]?.end_shape_index ?? 0] ?? 0) < middle) {
      index += 1;
    }
    return tags[index] ?? UNKNOWN;
  });
};

/** What a line is like to ride. */
export const findWays = async (line: readonly LatLon[], urgent = false): Promise<LegWays> => {
  const { edges, shape } = await ask(
    '/trace_attributes',
    Trace,
    {
      costing: 'bicycle',
      encoded_polyline: encodeLine(line),
      filters: { action: 'include', attributes: ATTRIBUTES },
      shape_match: 'walk_or_snap',
    },
    urgent,
  );
  const places = decodeLine(shape);
  return { lights: lightsOf(edges, places), ways: waysAlong(line, places, edges) };
};
