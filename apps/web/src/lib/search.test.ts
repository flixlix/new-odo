import type { SearchStep, TrackPoint } from '@odo/contract';
import { describe, expect, it } from 'vite-plus/test';

import { loopsOf, pathOf, wordsFor } from './search.ts';

const track: TrackPoint[] = [
  [9, 47, 400, 0],
  [9.1, 47, 410, 7600],
  [9.1, 47.02, 420, 9800],
  [9, 47, 400, 18_000],
];
const loop: SearchStep = { distance: 18_000, step: 'loop', track };
const tried = (step: Partial<Extract<SearchStep, { step: 'try' }>>): SearchStep => ({
  last: null,
  reason: 'other',
  step: 'try',
  stop: null,
  ...step,
});

describe('the words for a search', () => {
  it.each([
    [[], 'Looking for a good café'],
    [[tried({ reason: 'first' })], 'Trying a first loop'],
    [[tried({ reason: 'first', stop: 'Café Central, Markt 1, Singen' })], 'Trying a loop to Café Central'],
    [[tried({}), loop], 'Trying another way around'],
    [[loop, tried({ last: 58_200, reason: 'shorter' })], '58 km is too long, trying a shorter loop'],
    [[loop, tried({ last: 9400, reason: 'longer' })], '9.4 km is too short, trying a longer loop'],
    [[loop, { step: 'found' } as const], 'Found one, giving it a name'],
  ])('%j', (steps, words) => {
    expect(wordsFor(steps, 'cafe')).toBe(words);
  });
});

describe('the loops of a search', () => {
  it('come in the order they were tried', () => {
    expect(loopsOf([tried({}), loop, tried({}), { ...loop, distance: 1 }])).toHaveLength(2);
  });

  it('fill their box without leaving it', () => {
    const numbers = [...pathOf(track).matchAll(/[\d.-]+/gu)].map(([text]) => Number(text));
    const xs = numbers.filter((_, index) => index % 2 === 0);
    const ys = numbers.filter((_, index) => index % 2 === 1);

    expect(Math.min(...xs)).toBeCloseTo(7);
    expect(Math.max(...xs)).toBeCloseTo(99);
    expect(Math.min(...ys)).toBeGreaterThan(7);
    expect(Math.max(...ys)).toBeLessThan(71);
    // North is up.
    expect(ys[2]).toBeLessThan(ys[1] ?? 0);
  });
});
