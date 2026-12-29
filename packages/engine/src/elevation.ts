import type { Climb, Difficulty, Steepness, TrackPoint } from '@odo/contract';

import { pointAt, trackLength } from './geo.ts';

const STEP = 50;
const SMOOTHING_RADIUS = 2;
const PIECE = 200;

export type ElevationSample = { readonly at: number; readonly elevation: number };

/** Evenly spaced, smoothed elevations. Raw terrain models are too noisy to add up. */
export const sampleElevation = (track: readonly TrackPoint[], step: number = STEP): ElevationSample[] => {
  const length = trackLength(track);
  const count = Math.max(2, Math.round(length / step) + 1);
  const raw = Array.from({ length: count }, (_, index) => {
    const at = (length * index) / (count - 1);
    return { at, elevation: pointAt(track, at)[2] };
  });
  return raw.map((sample, index) => {
    const window = raw.slice(Math.max(0, index - SMOOTHING_RADIUS), index + SMOOTHING_RADIUS + 1);
    return {
      at: sample.at,
      elevation: window.reduce((sum, item) => sum + item.elevation, 0) / window.length,
    };
  });
};

export const sparkline = (track: readonly TrackPoint[], count = 60): number[] => {
  const length = trackLength(track);
  return sampleElevation(track, length / (count - 1)).map((sample) => Math.round(sample.elevation * 10) / 10);
};

/** Total ascent and descent, ignoring wiggles smaller than `threshold` metres. */
export const ascentAndDescent = (
  samples: readonly ElevationSample[],
  threshold = 3,
): { readonly ascent: number; readonly descent: number } => {
  let ascent = 0;
  let descent = 0;
  let reference = samples[0]?.elevation ?? 0;
  for (const { elevation } of samples) {
    const change = elevation - reference;
    if (Math.abs(change) >= threshold) {
      ascent += Math.max(0, change);
      descent += Math.max(0, -change);
      reference = elevation;
    }
  }
  return { ascent, descent };
};

export const steepnessOf = (grade: number): Steepness => {
  if (grade < 4) {
    return 'light';
  }
  if (grade < 7) {
    return 'medium';
  }
  return grade < 10 ? 'hard' : 'extreme';
};

type Range = { from: number; to: number };

/** Index ranges that rise, joined across dips that are small next to what was already climbed. */
const findRises = (samples: readonly ElevationSample[]): Range[] => {
  const rises: Range[] = [];
  let low = 0;
  let high = 0;
  const elevation = (index: number): number => samples[index]?.elevation ?? 0;
  const close = (): void => {
    if (high > low) {
      rises.push({ from: low, to: high });
    }
  };
  for (let index = 1; index < samples.length; index += 1) {
    const gained = elevation(high) - elevation(low);
    if (elevation(index) >= elevation(high)) {
      high = index;
    } else if (gained <= 0 && elevation(index) <= elevation(low)) {
      low = index;
      high = index;
    } else if (elevation(high) - elevation(index) > Math.max(8, gained * 0.25)) {
      close();
      low = index;
      high = index;
    }
  }
  close();
  return rises;
};

/** Drops the nearly flat run-up that every rise found this way begins and ends with. */
const trim = (samples: readonly ElevationSample[], range: Range): Range => {
  const gradeAt = (index: number): number => {
    const a = samples[index];
    const b = samples[index + 1];
    return a === undefined || b === undefined ? 0 : ((b.elevation - a.elevation) / (b.at - a.at)) * 100;
  };
  let { from, to } = range;
  while (from < to - 1 && gradeAt(from) < 2) {
    from += 1;
  }
  while (to > from + 1 && gradeAt(to - 1) < 1) {
    to -= 1;
  }
  return { from, to };
};

/** The part of a long, gentle rise that is a real climb: what gains the most over a grade of 3 %. */
const steepCore = (samples: readonly ElevationSample[], range: Range): Range => {
  let best = { ...range, to: range.from };
  let most = 0;
  let { from } = range;
  let gain = 0;
  for (let index = range.from; index < range.to; index += 1) {
    const [a, b] = [samples[index], samples[index + 1]];
    gain += a === undefined || b === undefined ? 0 : b.elevation - a.elevation - (b.at - a.at) * 0.03;
    if (gain <= 0) {
      gain = 0;
      from = index + 1;
    } else if (gain > most) {
      most = gain;
      best = { from, to: index + 1 };
    }
  }
  return best;
};

const averageOf = (samples: readonly ElevationSample[], { from, to }: Range): number => {
  const [a, b] = [samples[from], samples[to]];
  return a === undefined || b === undefined || b.at <= a.at
    ? 0
    : ((b.elevation - a.elevation) / (b.at - a.at)) * 100;
};

const GENTLE = 2.5;

const climbDifficulty = (ascent: number, averageGrade: number): Difficulty => {
  // Length times steepness, the idea behind most climb categories.
  const score = ascent * averageGrade;
  if (score < 150) {
    return 'easy';
  }
  if (score < 400) {
    return 'moderate';
  }
  if (score < 800) {
    return 'demanding';
  }
  return score < 2400 ? 'hard' : 'extreme';
};

const piecesOf = (samples: readonly ElevationSample[]): Climb['pieces'] => {
  const pieces: Climb['pieces'] = [];
  const stride = Math.max(1, Math.round(PIECE / STEP));
  for (let index = 0; index < samples.length - 1; index += stride) {
    const a = samples[index];
    const b = samples[Math.min(samples.length - 1, index + stride)];
    if (a !== undefined && b !== undefined && b.at > a.at) {
      const grade = ((b.elevation - a.elevation) / (b.at - a.at)) * 100;
      const steepness = steepnessOf(grade);
      const last = pieces.at(-1);
      if (last?.steepness === steepness) {
        const length = last.to - last.from;
        last.grade = (last.grade * length + grade * (b.at - a.at)) / (length + b.at - a.at);
        last.to = b.at;
      } else {
        pieces.push({ from: a.at, grade, steepness, to: b.at });
      }
    }
  }
  return pieces;
};

export const findClimbs = (samples: readonly ElevationSample[]): Climb[] =>
  findRises(samples).flatMap((rise) => {
    const whole = trim(samples, rise);
    const range = averageOf(samples, whole) < GENTLE ? steepCore(samples, whole) : whole;
    const part = samples.slice(range.from, range.to + 1);
    const [first] = part;
    const last = part.at(-1);
    if (first === undefined || last === undefined) {
      return [];
    }
    const length = last.at - first.at;
    const ascent = last.elevation - first.elevation;
    const averageGrade = length > 0 ? (ascent / length) * 100 : 0;
    if (ascent < 15 || averageGrade < GENTLE) {
      return [];
    }
    const pieces = piecesOf(part);
    return [
      {
        ascent,
        averageGrade,
        difficulty: climbDifficulty(ascent, averageGrade),
        from: first.at,
        maxGrade: Math.max(...pieces.map((piece) => piece.grade)),
        pieces,
        to: last.at,
      },
    ];
  });

const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

export const numberWord = (value: number): string => NUMBERS[value] ?? String(value);

export const describeClimbs = (climbs: readonly Climb[], ascent: number, distance: number): string => {
  if (climbs.length === 0) {
    return ascent / Math.max(1, distance / 1000) < 4
      ? 'Almost completely flat.'
      : 'Gently rolling, without a real climb.';
  }
  const steep = climbs.filter((climb) => climb.maxGrade >= 7).length;
  const count = `${numberWord(climbs.length)} climb${climbs.length === 1 ? '' : 's'}`;
  if (steep === 0) {
    return climbs.length === 1
      ? `${count}, steady and never steep.`
      : `${count}, ${climbs.length === 2 ? 'both' : 'all of them'} gentle.`;
  }
  if (climbs.length === 1) {
    return `${count} with a steeper section.`;
  }
  if (steep === climbs.length) {
    return `${count}, ${steep === 2 ? 'both' : 'all'} with steeper sections.`;
  }
  return `${count}, ${numberWord(steep).toLowerCase()} with ${steep === 1 ? 'a steeper section' : 'steeper sections'}.`;
};
