import type { LatLon } from '@odo/contract';
import { decodeLine, distanceBetween, encodeLine } from '@odo/engine';
import { Hono } from 'hono';
import { z } from 'zod';

/** The same made-up landscape as the other stand-ins. */
type Landscape = {
  readonly elevationAt: (place: LatLon) => number;
  readonly winding: (waypoints: readonly LatLon[]) => LatLon[];
};

const Line = z.object({ encoded_polyline: z.string() });
const Stops = z.object({ locations: z.array(z.object({ lat: z.number(), lon: z.number() })) });

const STEP = 30;

const heightsOf = (line: readonly LatLon[], elevationAt: Landscape['elevationAt']): number[] => {
  const heights: number[] = [];
  let walked = 0;
  for (const [index, place] of line.entries()) {
    const previous = line[index - 1];
    walked += previous === undefined ? 0 : distanceBetween(previous, place);
    while (heights.length * STEP <= walked) {
      heights.push(Math.round(elevationAt(place)));
    }
  }
  return heights;
};

const EDGES = [
  { cycle_lane: 'separated', road_class: 'service_other', surface: 'paved_smooth', use: 'cycleway' },
  { bicycle_network: 2, road_class: 'unclassified', surface: 'compacted', use: 'track' },
  { road_class: 'secondary', speed_limit: 100, surface: 'paved_smooth', use: 'road' },
  { road_class: 'residential', surface: 'paved_rough', use: 'road' },
];

/** Points of a line that share one road. */
const ROAD = 14;

const edgesOf = (line: readonly LatLon[]): object[] =>
  Array.from({ length: Math.ceil((line.length - 1) / ROAD) }, (_, index) => ({
    ...EDGES[index % EDGES.length],
    begin_shape_index: index * ROAD,
    end_node: { traffic_signal: index % 6 === 5 },
    end_shape_index: Math.min(line.length - 1, (index + 1) * ROAD),
  }));

export const fakeValhalla = ({ elevationAt, winding }: Landscape): Hono => {
  const legOf = (line: readonly LatLon[]): object => ({
    elevation: heightsOf(line, elevationAt),
    elevation_interval: STEP,
    maneuvers: line.flatMap((_, index) => (index % 12 === 6 ? [{ begin_shape_index: index, type: 10 }] : [])),
    shape: encodeLine(line),
  });
  return new Hono()
    .post('/route', async (context) => {
      const { locations } = Stops.parse(await context.req.json());
      // The Atlantic has no roads.
      if (locations.some(({ lon }) => lon < -20)) {
        return context.json({ error: 'No suitable edges near location', error_code: 171 }, 400);
      }
      const legs = locations.slice(1).map((to, index) => legOf(winding([locations[index] ?? to, to])));
      return context.json({ trip: { legs } });
    })
    .post('/trace_route', async (context) => {
      const { encoded_polyline: line } = Line.parse(await context.req.json());
      return context.json({ trip: { legs: [legOf(decodeLine(line))] } });
    })
    .post('/height', async (context) => {
      const { encoded_polyline: line } = Line.parse(await context.req.json());
      return context.json({ height: decodeLine(line).map(elevationAt) });
    })
    .post('/trace_attributes', async (context) => {
      const { encoded_polyline: line } = Line.parse(await context.req.json());
      return context.json({ edges: edgesOf(decodeLine(line)), shape: line });
    });
};
