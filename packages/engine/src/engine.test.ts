import type {
  LatLon,
  Onboarding,
  RideWishes,
  Route,
  RouteProfile,
  TerrainSpan,
  TrackPoint,
} from '@odo/contract';
import { describe, expect, it, vi } from 'vite-plus/test';

import type { Line, RoutingRequest, RiderModel, WeatherHour, WeatherStation } from './index.ts';
import {
  UNCALIBRATED,
  ascentAndDescent,
  buildForecast,
  buildSections,
  defaultProfiles,
  describeClimbs,
  describeRoute,
  difficultyFor,
  distanceBetween,
  distanceForDuration,
  estimateDuration,
  expectedSpeed,
  findClimbs,
  findTurns,
  flatSpeed,
  guide,
  generateLoop,
  generateRejoin,
  generateReturn,
  learnFrom,
  nameRoute,
  nearestOnTrack,
  orderForMoment,
  overlapShare,
  prepareFor,
  removeSpurs,
  riderModel,
  roadSpans,
  roadTypeOf,
  sampleElevation,
  sharesOf,
  simplifyLine,
  terrainOf,
  terrainSpans,
  toGpx,
  toTcx,
  toLine,
  trackLength,
  warningsFor,
  windEffects,
} from './index.ts';
import { START, elevationAt, worldEngine } from './world.fixture.ts';

const rider: RiderModel = {
  bike: 'gravel',
  calibration: UNCALIBRATED,
  level: 'intermediate',
  pace: 1,
  usualMinutes: 120,
};
const wishes: RideWishes = {
  bike: null,
  direction: 'any',
  elevation: 'rolling',
  length: { by: 'distance', km: 40 },
  quiet: true,
  stop: 'none',
  surface: 'mixed',
};

const profile = (heights: readonly (readonly [number, number])[]): TrackPoint[] =>
  heights.map(([at, elevation]) => [9 + at / 75_000, 47.85, elevation, at]);

const makeLoop = async (seed: number): Promise<number> => {
  const loop = await generateLoop({ rider, seed, start: START, wishes }, worldEngine, async () => []);
  return loop.track[40]?.[1] ?? 0;
};

const place = (lat: number, lon: number): { lat: number; lon: number; elevation: number } => ({
  elevation: 0,
  lat,
  lon,
});

/** Hills in the north only. */
const land = (spot: LatLon): number => 400 + (spot.lat > START.lat ? (elevationAt(spot) - 400) * 3 : 0);

const level: typeof worldEngine = async (request) => {
  // Roads here take twice the detours that loops are planned with.
  const waypoints = request.waypoints.map(({ lat, lon }) => ({
    lat: START.lat + (lat - START.lat) * 1.6,
    lon: START.lon + (lon - START.lon) * 1.6,
  }));
  const route = await worldEngine({ ...request, waypoints });
  return { ...route, points: route.points.map((point) => ({ ...point, elevation: 400 })) };
};

const hills: typeof worldEngine = async (request) => {
  const route = await worldEngine(request);
  return { ...route, points: route.points.map((point) => ({ ...point, elevation: land(point) })) };
};

/** How far north a loop leads, in degrees. */
const latOf = async (elevation: 'flat' | 'max', seed: number): Promise<number> => {
  const loop = await generateLoop(
    { rider, seed, start: START, wishes: { ...wishes, elevation } },
    hills,
    async () => [],
    async () => land,
  );
  return loop.track.reduce((sum, point) => sum + point[1], 0) / loop.track.length;
};

describe('loop generation', () => {
  it('starts and ends at the rider and lands close to the distance they asked for', async () => {
    const loop = await generateLoop({ rider, seed: 4, start: START, wishes }, worldEngine, async () => []);
    const [first] = loop.track;
    const last = loop.track.at(-1);

    expect(trackLength(loop.track)).toBeGreaterThan(40_000 * 0.88);
    expect(trackLength(loop.track)).toBeLessThan(40_000 * 1.12);
    expect(first?.[0]).toBeCloseTo(START.lon, 4);
    expect(last?.[1]).toBeCloseTo(START.lat, 4);
    expect(overlapShare(loop.track)).toBeLessThan(0.1);
  });

  it('never crosses a lake by ferry, even when the routing service suggests it', async () => {
    let asked = 0;
    const loop = await generateLoop(
      { rider, seed: 4, start: START, wishes },
      async (request) => {
        const route = await worldEngine(request);
        asked += 1;
        return asked === 1
          ? { ...route, ways: route.ways.map((way, index) => (index === 90 ? { route: 'ferry' } : way)) }
          : route;
      },
      async () => [],
    );

    expect(asked).toBeGreaterThan(1);
    expect(loop.ways.filter((way) => way['route'] === 'ferry')).toHaveLength(0);
  });

  it('fits the time they have, also where it is hillier than they hoped', async () => {
    const wanted: RideWishes = { ...wishes, elevation: 'flat', length: { by: 'duration', minutes: 120 } };
    const loop = await generateLoop(
      { rider, seed: 4, start: START, wishes: wanted },
      worldEngine,
      async () => [],
    );
    const { duration } = describeRoute(loop, rider, wanted, null);

    expect(duration / 60).toBeGreaterThan(120 * 0.8);
    expect(duration / 60).toBeLessThan(120 * 1.2);
  });

  it('looks where the land is for a ride with climbs and for one without', async () => {
    const seeds = [1, 2, 3, 4, 5];
    const hilly = await Promise.all(seeds.map(async (seed) => latOf('max', seed)));
    const flat = await Promise.all(seeds.map(async (seed) => latOf('flat', seed)));

    expect(Math.min(...hilly)).toBeGreaterThan(START.lat);
    // The very foot of the hills is flat enough.
    expect(Math.max(...flat)).toBeLessThan(START.lat + 0.01);
  });

  it('keeps to the length also where there are none of the climbs they hoped for', async () => {
    const loop = await generateLoop(
      { rider, seed: 4, start: START, wishes: { ...wishes, elevation: 'max' } },
      level,
      async () => [],
    );

    expect(Math.abs(trackLength(loop.track) / 40_000 - 1)).toBeLessThan(0.1);
  });

  it('waits longer for a slow routing service while no ride is nearly long enough', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const loop = await generateLoop(
        { rider, seed: 4, start: START, wishes },
        async (request) => {
          vi.setSystemTime(Date.now() + 5000);
          // Where roads are this direct, loops turn out much shorter than expected.
          const waypoints = request.waypoints.map(({ lat, lon }) => ({
            lat: START.lat + (lat - START.lat) * 0.4,
            lon: START.lon + (lon - START.lon) * 0.4,
          }));
          return worldEngine({ ...request, waypoints });
        },
        async () => [],
      );

      expect(trackLength(loop.track)).toBeGreaterThan(40_000 * 0.8);
    } finally {
      vi.useRealTimers();
    }
  });

  it('rides towards the direction in the profile', async () => {
    const loop = await generateLoop(
      { rider, seed: 1, start: START, wishes: { ...wishes, direction: 'n' } },
      worldEngine,
      async () => [],
    );
    const meanLat = loop.track.reduce((sum, point) => sum + point[1], 0) / loop.track.length;

    expect(meanLat).toBeGreaterThan(START.lat + 0.02);
  });

  it('passes the stop it promises', async () => {
    const lake = { label: 'Strandbad', lat: 47.77, lon: 9.06 };
    const loop = await generateLoop(
      { rider, seed: 2, start: START, wishes: { ...wishes, stop: 'swim' } },
      worldEngine,
      async () => [lake],
    );

    expect(loop.stop?.label).toBe('Strandbad');
    expect(nearestOnTrack(loop.track, lake).offset).toBeLessThan(50);
  });

  it('looks for another stop when the first ones are hard to reach', async () => {
    const lake = { label: 'Across the lake', lat: 47.77, lon: 9.06 };
    const near = { label: 'On this side', lat: 47.93, lon: 8.96 };
    const loop = await generateLoop(
      { rider, seed: 2, start: START, wishes: { ...wishes, stop: 'cafe' } },
      async (request) => {
        if (request.waypoints.some((point) => distanceBetween(point, lake) < 100)) {
          throw new Error('operation killed');
        }
        return worldEngine(request);
      },
      async () => [lake, near],
    );

    expect(loop.stop?.label).toBe('On this side');
  });

  it('gives the same loop for the same seed and another one for the next', async () => {
    await expect(makeLoop(9)).resolves.toBe(await makeLoop(9));
    await expect(makeLoop(9)).resolves.not.toBe(await makeLoop(10));
  });

  it('says so when no road can be reached', async () => {
    const nowhere = generateLoop(
      { rider, seed: 1, start: START, wishes },
      async () => {
        throw new Error('position not mapped');
      },
      async () => [],
    );

    await expect(nowhere).rejects.toThrow('position not mapped');
  });

  it('finds the way home from the middle of a ride', async () => {
    const line = await generateReturn({ lat: 47.8, lon: 9.1 }, START, wishes, worldEngine);
    const last = line.track.at(-1);

    expect(distanceBetween({ lat: last?.[1] ?? 0, lon: last?.[0] ?? 0 }, START)).toBeLessThan(20);
  });
});

describe('rejoining a ride', () => {
  it('leads back to the plan and on to its end, away from the closed road', async () => {
    const loop = await generateLoop({ rider, seed: 4, start: START, wishes }, worldEngine, async () => []);
    const position = { lat: loop.track[60]?.[1] ?? 0, lon: loop.track[60]?.[0] ?? 0 };
    const requests: RoutingRequest[] = [];
    const line = await generateRejoin(
      position,
      { at: loop.track[60]?.[3] ?? 0, blocked: true, track: loop.track },
      wishes,
      async (request) => {
        requests.push(request);
        return worldEngine(request);
      },
    );
    const last = line.track.at(-1);

    expect(requests[0]?.avoid).not.toBeNull();
    expect(distanceBetween({ lat: last?.[1] ?? 0, lon: last?.[0] ?? 0 }, START)).toBeLessThan(20);
  });
});

const corner = (turnLat: number): Line => {
  const points = [place(47, 9), place(47, 9.002), place(turnLat, 9.002)];
  const way = { highway: 'residential' };
  return toLine({ junctions: [{ exit: null, lat: 47, lon: 9.002 }], points, ways: [way, way] });
};

const plannedRide = async (): Promise<Route> => {
  const loop = await generateLoop({ rider, seed: 4, start: START, wishes }, worldEngine, async () => []);
  const facts = describeRoute(loop, rider, wishes, null);
  return {
    ...facts,
    color: '#088559',
    createdAt: '',
    id: '',
    name: '',
    profileId: null,
    profileName: '',
    ridden: false,
    saved: false,
    shareId: null,
    startTime: '',
  };
};

describe('navigation', () => {
  it('does not mistake the start of a loop for its end', async () => {
    const route = await plannedRide();
    const start = guide(route, START, 0);
    const end = guide(route, START, route.distance - 50);

    expect(start.arrived).toBe(false);
    expect(start.remaining).toBeCloseTo(route.distance, -2);
    expect(end.arrived).toBe(true);
  });

  it('notices when the rider leaves the route', async () => {
    const route = await plannedRide();
    const [first] = route.track;

    expect(guide(route, { lat: (first?.[1] ?? 0) - 0.02, lon: first?.[0] ?? 0 }, 0).offRoute).toBe(true);
  });

  it('does not jump ahead to the next point where points are far apart', () => {
    const line: TrackPoint[] = [
      [9, 48, 400, 0],
      [9.0134, 48, 400, 1000],
      [9.0268, 48, 400, 2000],
    ];
    const route = { duration: 400, track: line, turns: [{ at: 1000, exit: null, kind: 'left' as const }] };

    expect(guide(route, { lat: 48, lon: 9.0132 }, 950).nextIn).toBeCloseTo(15, -1);
  });
});

describe('turns', () => {
  it('tells left from right, at the junction', () => {
    const [left] = findTurns(corner(47.002));
    const [right] = findTurns(corner(46.998));

    expect(left).toMatchObject({ at: 152, kind: 'left' });
    expect(right?.kind).toBe('right');
  });

  it('says nothing where the route goes straight on', () => {
    const line = corner(47.002);

    expect(findTurns({ ...line, junctions: [{ exit: null, lat: 47, lon: 9 }] })).toStrictEqual([]);
  });
});

describe('spurs', () => {
  const road = { highway: 'residential' };
  const route = {
    points: [place(47, 9), place(47, 9.01), place(47.01, 9.01), place(47, 9.01), place(47, 9.02)],
    junctions: [],
    ways: [road, road, road, road],
  };

  it('removes a ride up to a waypoint and back', () => {
    const clean = removeSpurs(route, null);

    expect(clean.points).toHaveLength(3);
    expect(clean.ways).toHaveLength(2);
  });

  it('removes one that turns around the block at its end', () => {
    const [stem, tip] = [place(47.02, 9.01), place(47.03, 9.01)];
    const points = [
      place(47, 9),
      place(47, 9.01),
      place(47.01, 9.01),
      stem,
      tip,
      place(47.03, 9.012),
      stem,
      place(47.01, 9.01),
      place(47, 9.01),
      place(47, 9.1),
      place(47.1, 9.1),
    ];
    const clean = removeSpurs({ junctions: [], points, ways: points.slice(1).map(() => ({})) }, null);

    expect(clean.points.map(({ lat, lon }) => [lat, lon])).toStrictEqual([
      [47, 9],
      [47, 9.01],
      [47, 9.1],
      [47.1, 9.1],
    ]);
    expect(clean.ways).toHaveLength(3);
  });

  it('keeps the one that leads to a wanted stop', () => {
    expect(removeSpurs(route, { lat: 47.01, lon: 9.01 }).points).toHaveLength(5);
  });
});

describe('elevation', () => {
  const track = profile([
    [0, 300],
    [2000, 300],
    [4000, 420],
    [6000, 300],
    [9000, 300],
    [10_000, 340],
    [12_000, 300],
  ]);

  it('finds each climb with its length, ascent and grade', () => {
    const climbs = findClimbs(sampleElevation(track));

    expect(climbs).toHaveLength(2);
    expect(climbs[0]?.ascent).toBeGreaterThan(105);
    expect(climbs[0]?.averageGrade).toBeCloseTo(6, 0);
    expect(climbs[0]?.pieces.at(0)?.from).toBeCloseTo(climbs[0]?.from ?? 0, 5);
    expect(describeClimbs(climbs, 160, 12_000)).toBe('Two climbs, both gentle.');
  });

  it('does not count noise as ascent', () => {
    const noisy = profile(Array.from({ length: 200 }, (_, index) => [index * 50, 300 + (index % 2)]));

    expect(ascentAndDescent(sampleElevation(noisy)).ascent).toBe(0);
  });
});

describe('ways', () => {
  it('reads surfaces and road types from OpenStreetMap tags', () => {
    expect(terrainOf({ highway: 'track', tracktype: 'grade2' })).toBe('gravel');
    expect(terrainOf({ highway: 'residential', surface: 'sett' })).toBe('cobblestones');
    expect(terrainOf({ highway: 'secondary' })).toBe('asphalt');
    expect(roadTypeOf({ 'cycleway:right': 'track', highway: 'secondary' })).toBe('cycleway');
    expect(roadTypeOf({ highway: 'tertiary_link' })).toBe('country_road');
    expect(roadTypeOf({ highway: 'track' })).toBe('backroad');
  });

  it('adds up to the whole route', async () => {
    const line = toLine(
      await worldEngine({ avoid: null, waypoints: [START, { lat: 47.9, lon: 8.95 }, START], wishes }),
    );
    const total = sharesOf(terrainSpans(line)).reduce((sum, share) => sum + share.distance, 0);

    expect(total).toBeCloseTo(trackLength(line.track), 3);
  });
});

describe('sections', () => {
  it('covers the route from start to end without gaps', async () => {
    const line = toLine(
      await worldEngine({
        avoid: null,
        waypoints: [START, { lat: 47.95, lon: 8.85 }, { lat: 47.9, lon: 9.2 }, START],
        wishes,
      }),
    );
    const sections = buildSections(line, sampleElevation(line.track), roadSpans(line));

    expect(sections.length).toBeGreaterThanOrEqual(3);
    expect(sections.length).toBeLessThanOrEqual(8);
    expect(sections[0]?.from).toBe(0);
    expect(sections.at(-1)?.to).toBeCloseTo(trackLength(line.track), 3);

    for (const [index, section] of sections.entries()) {
      expect(sections[index + 1]?.from ?? section.to).toBeCloseTo(section.to, 5);
    }

    expect(new Set(sections.map((section) => section.name)).size).toBe(sections.length);
  });
});

describe('effort', () => {
  it('matches the example ride in the design: 41 km and 228 m in about 2 h 15', () => {
    const duration = estimateDuration(
      rider,
      [
        { from: 0, kind: 'gravel', to: 25_000 },
        { from: 25_000, kind: 'asphalt', to: 41_000 },
      ],
      228,
    );

    expect(duration / 60).toBeGreaterThan(120);
    expect(duration / 60).toBeLessThan(155);
  });

  it('judges one route differently for different riders', () => {
    expect(difficultyFor({ ...rider, level: 'expert' }, 60_000, 900, 0)).toBe('moderate');
    expect(difficultyFor({ ...rider, level: 'beginner' }, 60_000, 900, 0)).toBe('extreme');
  });

  it('never calls an ordinary ride demanding', () => {
    const beginner: RiderModel = { ...rider, level: 'beginner' };

    expect(difficultyFor(beginner, distanceForDuration(beginner, 120, 5), 100, 0)).toBe('moderate');
  });
});

describe('conditions', () => {
  const start = Date.UTC(2026, 5, 25, 13);
  const track = profile([
    [0, 300],
    [20_000, 300],
  ]);
  const hour = (offset: number, change: Partial<WeatherHour> = {}): WeatherHour => ({
    cloudCover: 10,
    code: 0,
    gusts: 25,
    night: false,
    rain: 0,
    rainChance: 5,
    temperature: 24,
    time: start + offset * 3_600_000,
    windFrom: 270,
    windSpeed: 20,
    ...change,
  });
  const stationWith = (change: Partial<WeatherHour>): WeatherStation => ({
    at: 0,
    hours: [0, 1, 2, 3].map((offset) => hour(offset, change)),
    sunrises: [],
    sunsets: [start + 1.5 * 3_600_000],
  });
  const moving = { distance: 20_000, duration: 7200, start };

  it('calls a west wind a tailwind when riding east', () => {
    const effects = windEffects(track, [stationWith({})], moving);

    expect(effects[20]?.effect).toBeCloseTo(20, 0);
    expect(windEffects(track, [stationWith({ windFrom: 90 })], moving)[20]?.effect).toBeCloseTo(-20, 0);
    expect(windEffects(track, [stationWith({ windFrom: 0 })], moving)[20]?.cross).toBeCloseTo(20, 0);
  });

  it('says how much of the ride is windy', () => {
    const against = stationWith({ windFrom: 90 });
    const later = [2, 3].map((offset) => hour(offset, { windFrom: 90, windSpeed: 22 }));
    const turning = { ...against, hours: [hour(0), hour(1), ...later] };

    expect(buildForecast(track, [against], moving)?.windText).toBe(
      'Expect some headwind for most of your ride.',
    );
    expect(buildForecast(track, [turning], { ...moving, duration: 10_800 })?.windText).toBe(
      'Expect some headwind in the second half of your ride.',
    );
  });

  it('puts the sunset between the hours', () => {
    const tiles = buildForecast(track, [stationWith({})], moving)?.tiles.map((tile) => tile.type);

    expect(tiles).toStrictEqual(['hour', 'hour', 'sunset', 'hour']);
  });

  it('has no forecast outside the forecast range', () => {
    expect(buildForecast(track, [stationWith({})], { ...moving, start: start + 1e10 })).toBeNull();
  });

  it('packs for the weather', () => {
    const dry = prepareFor(rider, [stationWith({})], moving, 100).map((item) => item.kind);
    const wet = prepareFor(
      rider,
      [stationWith({ rain: 1, rainChance: 80, temperature: 6 })],
      moving,
      100,
    ).map((item) => item.kind);

    expect(dry).toStrictEqual(['water', 'food', 'no_rain_jacket']);
    expect(wet).toStrictEqual(['water', 'food', 'rain_jacket', 'warm_layer']);
  });

  it('says that rain is likely, also where hardly any will fall', () => {
    const stations = [stationWith({ cloudCover: 100, code: 3, rain: 0.1, rainChance: 95 })];
    const warnings = warningsFor({ hazards: [], moving, shade: 0, stations, terrain: [] });

    expect(warnings.map((warning) => warning.title)).toStrictEqual(['Rain is likely']);
    expect(buildForecast(track, stations, moving)?.weatherText).toContain('some rain');
  });

  it('warns about sun, cobblestones and reported hazards, in riding order', () => {
    const warnings = warningsFor({
      hazards: [{ kind: 'construction', from: 3000, to: 6000, note: '' }],
      moving,
      shade: 0,
      stations: [stationWith({})],
      terrain: [{ from: 9500, to: 10_200, kind: 'cobblestones' }],
    });

    expect(warnings.map((warning) => warning.kind)).toStrictEqual(['sun', 'construction', 'cobblestones']);
  });
});

describe('average speed', () => {
  const facts = {
    averageSpeed: null,
    bike: 'gravel',
    calibration: UNCALIBRATED,
    level: 'intermediate',
    usualMinutes: 120,
  } as const;
  const ride: TerrainSpan[] = [{ from: 0, kind: 'asphalt', to: 50_000 }];

  it('is what an ordinary ride comes out at', () => {
    const hours = estimateDuration(riderModel({ ...facts, averageSpeed: 25 }, null), ride, 300) / 3600;

    expect(50 / hours).toBeGreaterThan(24);
    expect(50 / hours).toBeLessThan(26.5);
  });

  it('makes rides of the same time longer for a faster rider', () => {
    const of = (averageSpeed: number | null): number =>
      distanceForDuration(riderModel({ ...facts, averageSpeed }, null), 120, 8) / 1000;

    expect(of(28) / of(14)).toBeCloseTo(2, 5);
    expect(of(expectedSpeed(facts))).toBeCloseTo(of(null), 5);
  });

  it('carries over to another bike', () => {
    const rider25 = { ...facts, averageSpeed: 25 };

    expect(flatSpeed(riderModel(rider25, 'road'))).toBeGreaterThan(flatSpeed(riderModel(rider25, null)));
  });
});

describe('learning from feedback', () => {
  const ride = { duration: 7200, unpavedShare: 0.6 };
  const neutral = { disliked: [], effort: 0, enjoyment: 4, liked: [], minutes: null };

  it('slows predictions down for a rider who took longer', () => {
    expect(learnFrom(UNCALIBRATED, { ...neutral, minutes: 150 }, ride).speed).toBeLessThan(1);
  });

  it('makes routes count as harder after one that felt too hard', () => {
    expect(learnFrom(UNCALIBRATED, { ...neutral, effort: 2 }, ride).capacity).toBeLessThan(1);
  });

  it('learns a taste for gravel', () => {
    expect(learnFrom(UNCALIBRATED, { ...neutral, liked: ['surface'] }, ride).unpavedTaste).toBeGreaterThan(0);
  });

  it('changes nothing but the count when a ride went as predicted', () => {
    expect(learnFrom(UNCALIBRATED, neutral, ride)).toStrictEqual({ ...UNCALIBRATED, rides: 1 });
  });
});

describe('profiles', () => {
  const answers: Onboarding = {
    averageSpeed: null,
    avoid: [],
    bike: 'gravel',
    home: null,
    level: 'intermediate',
    priorities: ['nature'],
    usualMinutes: 120,
  };
  const profiles: RouteProfile[] = defaultProfiles(answers).map((input, position) => ({
    ...input,
    id: String(position),
    position,
  }));

  it('opens with the profile that fits the moment', () => {
    expect(orderForMoment(profiles, new Date(2026, 6, 4, 9))[0]?.name).toBe('Most elevation');
    expect(orderForMoment(profiles, new Date(2026, 6, 1, 13))[0]?.name).toBe('Go for a swim');
    expect(orderForMoment(profiles, new Date(2026, 6, 1, 18))[0]?.name).toBe('Chill Ride');
  });

  it('does not send anyone swimming in December', () => {
    expect(orderForMoment(profiles, new Date(2026, 11, 28, 13))[0]?.name).toBe('Chill Ride');
  });

  it('listens to what makes a ride a good one', () => {
    const wishful = defaultProfiles({
      ...answers,
      avoid: ['climbs'],
      priorities: ['cafes', 'viewpoints'],
    });

    expect(wishful.map((input) => input.wishes.stop)).toStrictEqual(['cafe', 'swim', 'none', 'viewpoint']);
    expect(wishful.at(-1)?.moment).toBeNull();
  });
});

describe('output', () => {
  it('writes a GPX file with escaped names', () => {
    const gpx = toGpx(
      'Gravel & "Lake"',
      profile([
        [0, 300],
        [100, 301],
      ]),
      [],
    );

    expect(gpx).toContain('<name>Gravel &amp; &quot;Lake&quot;</name>');
    expect(gpx.match(/<trkpt/gu)).toHaveLength(2);
  });

  it('writes a course with its turns for bike computers', () => {
    const tcx = toTcx({
      averageSpeed: 20,
      distance: 2000,
      name: 'Gravel & a very long name',
      startTime: '2026-06-24T08:00:00Z',
      track: profile([
        [0, 300],
        [1000, 301],
        [2000, 300],
      ]),
      turns: [
        { at: 1000, exit: null, kind: 'sharp_left' },
        { at: 1500, exit: 2, kind: 'roundabout' },
      ],
    });

    expect(tcx).toContain('<Name>Gravel &amp; a very</Name>');
    expect(tcx.match(/<Trackpoint>/gu)).toHaveLength(3);
    expect(tcx).toMatch(/<Name>Left<\/Name><Time>2026-06-24T08:03:00.000Z.*Turn sharp left/u);
    expect(tcx).toContain('Roundabout, exit 2');
  });

  it('names rides after their stop', () => {
    const name = nameRoute({
      ascent: 280,
      distance: 35_000,
      mainKind: 'flat',
      seed: 1,
      startHour: 13,
      stopName: 'the Lake',
      unpavedShare: 0.6,
      wishes,
    });

    expect(name).toBe('Gravel to the Lake');
  });

  it('keeps the shape and length of a simplified track', async () => {
    const line = toLine(
      await worldEngine({ avoid: null, waypoints: [START, { lat: 47.95, lon: 8.85 }, START], wishes }),
    );
    const simple = simplifyLine(line);

    expect(simple.length).toBeLessThanOrEqual(line.track.length);
    expect(trackLength(simple)).toBeCloseTo(trackLength(line.track), 0);
  });
});
