import type { TrackPoint } from '@odo/contract';

import { overlapShare } from './raw-route.ts';
import type { Line, WayTags } from './raw-route.ts';
import { roadTypeOf, sharesOf, spansOf, terrainOf } from './ways.ts';
import type { Share, Span } from './ways.ts';

/** What a rider sees around them. Riders asked for this more than for anything else. */
export type Scenery = 'forest' | 'open' | 'town' | 'water';

/** How much of the traffic a rider has to share the way with. */
export type Calm = 'busy' | 'calm' | 'free';

const level = (tags: WayTags, name: string): number => Number(tags[`estimated_${name}_class`] ?? 0);

/** Water before trees, because a path along a lake is remembered for the lake. */
export const sceneryOf = (tags: WayTags): Scenery => {
  if (level(tags, 'river') >= 3) {
    return 'water';
  }
  if (level(tags, 'forest') >= 4) {
    return 'forest';
  }
  return level(tags, 'town') >= 3 ? 'town' : 'open';
};

const BUSY = new Set(['trunk', 'primary', 'secondary']);

/** From this speed limit on, a small road without a lane is no longer a quiet one. */
const FAST = 70;

export const calmOf = (tags: WayTags): Calm => {
  const type = roadTypeOf(tags);
  if (type === 'cycleway' || type === 'path' || tags['highway'] === 'track') {
    return 'free';
  }
  const highway = (tags['highway'] ?? '').replace(/_link$/u, '');
  const limit = Number(tags['maxspeed'] ?? 0);
  const lane = tags['cycleway'] === 'lane';
  if (BUSY.has(highway)) {
    return lane && limit <= 50 && highway !== 'trunk' ? 'calm' : 'busy';
  }
  return highway === 'tertiary' && !lane && limit >= FAST ? 'busy' : 'calm';
};

/** On a signposted cycle route, which is usually nicer than the road beside it. */
export const isSigned = (tags: WayTags): boolean => tags['route_bicycle'] === 'yes';

/** The share of a line on ways that match. */
export const shareWhere = (line: Line, matches: (tags: WayTags) => boolean): number => {
  let found = 0;
  let previous: TrackPoint | undefined;
  for (const [index, point] of line.track.entries()) {
    const tags = line.ways[index - 1];
    if (previous !== undefined && tags !== undefined && matches(tags)) {
      found += point[3] - previous[3];
    }
    previous = point;
  }
  const length = previous?.[3] ?? 0;
  return length > 0 ? found / length : 0;
};

export type Surroundings = {
  readonly scenery: readonly Span<Scenery>[];
  readonly calm: readonly Span<Calm>[];
  /** Shares of the ride, 0 to 1. */
  readonly signed: number;
  readonly doubled: number;
};

/** Nothing is known about the traffic on a line without roads, such as a recording from off the map. */
const hasRoads = ({ ways }: Line): boolean => ways.some(({ highway }) => highway !== undefined);

export const surroundingsOf = (line: Line): Surroundings => ({
  calm: hasRoads(line) ? spansOf(line, calmOf, 60) : [],
  doubled: overlapShare(line.track),
  scenery: spansOf(line, sceneryOf, 150),
  signed: shareWhere(line, isSigned),
});

export const shareOf = <Kind extends string>(shares: readonly Share<Kind>[], kind: Kind): number =>
  shares.find((share) => share.kind === kind)?.share ?? 0;

/** What a rider can want more of, besides length, climbing and surface. */
export type Taste = 'cycleways' | 'flow' | 'quiet' | 'scenery' | 'shade' | 'water' | 'wind';

/** Between 0 and 1 for each priority: how much of it a line has. Wind depends on the day, so it is not here. */
export const meritsOf = (line: Line, lights: number): Readonly<Record<Exclude<Taste, 'wind'>, number>> => {
  const scenery = sharesOf(spansOf(line, sceneryOf, 0));
  const calm = sharesOf(spansOf(line, calmOf, 0));
  const kilometres = Math.max(1, (line.track.at(-1)?.[3] ?? 0) / 1000);
  const forest = shareOf(scenery, 'forest');
  const water = shareOf(scenery, 'water');
  const town = shareOf(scenery, 'town');
  const seen = [forest, water, shareOf(scenery, 'open')].filter((share) => share > 0.12).length;
  return {
    cycleways: shareWhere(line, (tags) => roadTypeOf(tags) === 'cycleway'),
    // A light every kilometre is a stop-and-go ride, and none in ten is flow. Rough ground breaks it as well.
    flow:
      Math.max(0, 1 - (lights / kilometres) * 1.2) *
      (1 - shareWhere(line, (tags) => ['cobblestones', 'dirt'].includes(terrainOf(tags))) / 2),
    quiet: 1 - shareOf(calm, 'busy') - shareOf(calm, 'calm') * 0.3,
    // Woods and water, some of each rather than all of one, and not much town.
    scenery: Math.min(1, forest * 0.8 + water * 1.6 + seen * 0.12) * (1 - town * 0.8),
    shade: forest,
    water: Math.min(1, water * 2),
  };
};

const percent = (share: number): string => `${Math.round(share * 100)}%`;

const CALM_TEXT = [
  [0.02, 'Hardly a car anywhere on this one.'],
  [0.15, 'Mostly calm, with a short stretch on a busy road.'],
  [0.35, 'Some of it is on busy roads without a lane for bikes.'],
] as const;

export const describeCalm = ({ calm }: Pick<Surroundings, 'calm'>): string => {
  if (calm.length === 0) {
    return 'Not known here.';
  }
  const busy = shareOf(sharesOf(calm), 'busy');
  return (
    CALM_TEXT.find(([most]) => busy <= most)?.[1] ??
    `${percent(busy)} is on busy roads without a lane for bikes.`
  );
};

const SEEN: Readonly<Record<Scenery, string>> = {
  forest: 'through woods',
  open: 'through open country',
  town: 'through villages and towns',
  water: 'by the water',
};

export const describeScenery = ({ scenery }: Pick<Surroundings, 'scenery'>): string => {
  const [most, second] = sharesOf(scenery);
  if (most === undefined) {
    return 'Not known here.';
  }
  const rest =
    second === undefined || second.share < 0.12 ? '' : `, ${percent(second.share)} ${SEEN[second.kind]}`;
  return `${percent(most.share)} ${SEEN[most.kind]}${rest}.`;
};
