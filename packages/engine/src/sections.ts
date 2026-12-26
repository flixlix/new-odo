import type { RoadSpan, Section, SectionKind, TrackPoint } from '@odo/contract';

import type { ElevationSample } from './elevation.ts';
import { ascentAndDescent, describeClimbs, findClimbs } from './elevation.ts';
import { trackLength } from './geo.ts';
import type { Line, WayTags } from './raw-route.ts';

/** A section per ~10 km, but never fewer than three or more than six: enough to tell a story. */
const sectionCount = (distance: number): number => Math.max(3, Math.min(6, Math.round(distance / 10_000)));
const level = (tags: WayTags, name: string): number => Number(tags[`estimated_${name}_class`] ?? 0);

type Block = { from: number; to: number; kind: SectionKind };

const weightOf = (line: Line, from: number, to: number, matches: (tags: WayTags) => boolean): number => {
  let total = 0;
  for (const [index, tags] of line.ways.entries()) {
    const a = line.track[index]?.[3] ?? 0;
    const b = line.track[index + 1]?.[3] ?? 0;
    const inside = Math.min(to, b) - Math.max(from, a);
    if (inside > 0 && matches(tags)) {
      total += inside;
    }
  }
  return total / (to - from);
};

const isTown = (tags: WayTags): boolean =>
  ['residential', 'living_street', 'pedestrian'].includes(tags['highway'] ?? '') || level(tags, 'town') >= 3;
const classify = (line: Line, samples: readonly ElevationSample[], from: number, to: number): SectionKind => {
  if (weightOf(line, from, to, isTown) > 0.45) {
    return 'town';
  }
  const part = samples.filter((sample) => sample.at >= from && sample.at <= to);
  const { ascent, descent } = ascentAndDescent(part);
  const kilometres = (to - from) / 1000;
  if (weightOf(line, from, to, (tags) => level(tags, 'river') >= 3) > 0.4) {
    return 'water';
  }
  if (weightOf(line, from, to, (tags) => level(tags, 'forest') >= 4) > 0.45) {
    return 'forest';
  }
  if (ascent / kilometres > 16 && ascent > descent * 1.5) {
    return 'climb';
  }
  if (descent / kilometres > 16 && descent > ascent * 1.5) {
    return 'descent';
  }
  return (ascent + descent) / kilometres < 10 ? 'flat' : 'rolling';
};

/** Repeatedly joins the shortest block to its most similar neighbour until few enough are left. */
const mergeBlocks = (blocks: readonly Block[], wanted: number, shortest: number): Block[] => {
  const merged = blocks.map((block) => ({ ...block }));
  const join = (): void => {
    for (let index = merged.length - 1; index > 0; index -= 1) {
      const a = merged[index - 1];
      const b = merged[index];
      if (a !== undefined && b?.kind === a.kind) {
        a.to = b.to;
        merged.splice(index, 1);
      }
    }
  };
  join();
  for (;;) {
    const lengths = merged.map((block) => block.to - block.from);
    const smallest = Math.min(...lengths);
    if (merged.length <= 1 || (merged.length <= wanted && smallest >= shortest)) {
      return merged;
    }
    const index = lengths.indexOf(smallest);
    const before = lengths[index - 1] ?? -1;
    const after = lengths[index + 1] ?? -1;
    const target = merged[before > after ? index - 1 : index + 1];
    const removed = merged[index];
    if (target !== undefined && removed !== undefined) {
      target.from = Math.min(target.from, removed.from);
      target.to = Math.max(target.to, removed.to);
    }
    merged.splice(index, 1);
    join();
  }
};

/** A long uniform route still deserves chapters, so split what merging left too long. */
const splitLong = (blocks: readonly Block[], distance: number): Block[] =>
  blocks.flatMap((block) => {
    const length = block.to - block.from;
    const parts = Math.max(1, Math.round(length / Math.max(distance / 2.5, 6000)));
    return Array.from({ length: parts }, (_, index) => ({
      ...block,
      from: block.from + (length * index) / parts,
      to: block.from + (length * (index + 1)) / parts,
    }));
  });
const NAMES: Readonly<Record<SectionKind, readonly [string, string, string]>> = {
  climb: ['Straight up', 'The climb', 'One last climb'],
  descent: ['Rolling down', 'The descent', 'Downhill home'],
  flat: ['Warming up', 'Flat fields', 'Easy way home'],
  forest: ['Into the woods', 'Forest ride', 'Last trees'],
  rolling: ['First hills', 'Rolling hills', 'Rolling home'],
  town: ['Leaving town', 'Through town', 'Back into town'],
  water: ['Along the water', 'By the water', 'Waterside finish'],
};

const nameFor = (kind: SectionKind, index: number, last: number, climbs: number): string => {
  if (kind === 'forest' && climbs > 0) {
    return 'Forest climbs';
  }
  const [first, middle, final] = NAMES[kind];
  if (index === 0) {
    return first;
  }
  return index === last ? final : middle;
};

const uniqueNames = (sections: readonly Section[]): Section[] => {
  const seen = new Map<string, number>();
  return sections.map((section) => {
    const count = (seen.get(section.name) ?? 0) + 1;
    seen.set(section.name, count);
    return count === 1
      ? section
      : {
          ...section,
          name: count === 2 ? `More ${section.name.toLowerCase()}` : `${section.name} ${count}`,
        };
  });
};

const carShare = (roads: readonly RoadSpan[], from: number, to: number): number => {
  const shared = roads
    .filter((road) => road.kind === 'country_road' || road.kind === 'street')
    .reduce((sum, road) => {
      const inside = Math.min(to, road.to) - Math.max(from, road.from);
      return sum + Math.max(0, inside) * (road.kind === 'street' ? 0.6 : 1);
    }, 0);
  return Math.min(1, shared / (to - from));
};

export const buildSections = (
  line: Line,
  samples: readonly ElevationSample[],
  roads: readonly RoadSpan[],
): Section[] => {
  const distance = trackLength(line.track);
  const size = Math.max(500, distance / 40);
  const count = Math.max(1, Math.round(distance / size));
  const blocks = Array.from({ length: count }, (_, index): Block => {
    const from = (distance * index) / count;
    const to = (distance * (index + 1)) / count;
    return { from, kind: classify(line, samples, from, to), to };
  });
  const chapters = splitLong(mergeBlocks(blocks, sectionCount(distance), distance / 12), distance);
  return uniqueNames(
    chapters.map((block, index) => {
      const part = samples.filter((sample) => sample.at >= block.from && sample.at <= block.to);
      const climbs = findClimbs(part);
      return {
        ...block,
        carShare: carShare(roads, block.from, block.to),
        elevationSummary: describeClimbs(climbs, ascentAndDescent(part).ascent, block.to - block.from),
        name: nameFor(block.kind, index, chapters.length - 1, climbs.length),
      };
    }),
  );
};

export const sectionTrack = (track: readonly TrackPoint[], section: Section): TrackPoint[] =>
  track.filter((point) => point[3] >= section.from && point[3] <= section.to);
