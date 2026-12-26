import type { RideWishes, SectionKind } from '@odo/contract';

import { random } from './generate.ts';

export type NameInput = {
  readonly wishes: RideWishes;
  readonly distance: number;
  readonly ascent: number;
  readonly unpavedShare: number;
  readonly mainKind: SectionKind;
  readonly startHour: number;
  readonly stopName: string | null;
  readonly seed: number;
};

const adjectives = (input: NameInput): string[] => {
  const climbing = input.ascent / (input.distance / 1000);
  const words: string[] = [];
  if (input.startHour >= 17 && input.startHour < 22) {
    words.push('Sunset', 'Golden Hour', 'Evening');
  } else if (input.startHour < 10) {
    words.push('Sunrise', 'Early Bird', 'Morning');
  }
  if (input.distance > 140_000) {
    words.push('Century', 'All-Day');
  }
  if (climbing > 14) {
    words.push('Hilltop', 'Summit', 'Big Climb');
  } else if (climbing < 5) {
    words.push('Easy', 'Level', 'Smooth');
  }
  const scenery: Readonly<Record<SectionKind, readonly string[]>> = {
    climb: ['Uphill', 'Ridge'],
    descent: ['Valley', 'Downhill'],
    flat: ['Open Field', 'Meadow'],
    forest: ['Forest', 'Pine', 'Shady'],
    rolling: ['Rolling', 'Countryside'],
    town: ['Neighbourhood', 'Old Town'],
    water: ['Riverside', 'Waterline'],
  };
  words.push(...scenery[input.mainKind]);
  if (input.unpavedShare > 0.45) {
    words.push('Gravel', 'Dusty');
  }
  return words;
};

const nouns = (input: NameInput): string[] => {
  if (input.distance > 140_000) {
    return ['Crusher', 'Odyssey'];
  }
  if (input.ascent / (input.distance / 1000) > 14) {
    return ['Challenge', 'Traverse', 'Loop'];
  }
  return input.distance < 25_000 ? ['Spin', 'Lap', 'Loop'] : ['Cruise', 'Loop', 'Ramble', 'Ride'];
};

const pick = (words: readonly string[], value: number): string =>
  words[Math.floor(value * words.length)] ?? 'Loop';

/** A name that says something true about the ride, such as "Gravel to the Lake". */
export const nameRoute = (input: NameInput): string => {
  const next = random(input.seed + 7);
  if (input.stopName !== null) {
    const lead = input.unpavedShare > 0.45 ? 'Gravel' : pick(['Ride', 'Loop', 'Spin'], next());
    return `${lead} to ${input.stopName}`;
  }
  return `${pick(adjectives(input), next())} ${pick(nouns(input), next())}`;
};
