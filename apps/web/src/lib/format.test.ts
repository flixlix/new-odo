import { describe, expect, it } from 'vite-plus/test';

import { formatDuration, formatEnd, formatPercent, formatRange, formatStart } from './format.ts';

const NOW = new Date(2026, 4, 7, 23, 30);
const at = (...parts: readonly [number, number, number, number, number]): string =>
  new Date(...parts).toISOString();

describe('durations', () => {
  it('never look like metres', () => {
    expect([2160, 7200, 8100].map(formatDuration)).toStrictEqual(['36 min', '2 h', '2 h 15 min']);
  });
});

describe('shares', () => {
  it('do not call something small nothing', () => {
    expect([0, 0.004, 0.53].map(formatPercent)).toStrictEqual(['0%', '<1%', '53%']);
  });
});

describe('ranges', () => {
  it('are one number where both ends round to the same', () => {
    expect([formatRange(5200, 7700), formatRange(18_900, 19_100)]).toStrictEqual(['5.2–7.7 km', 'at 19 km']);
  });
});

describe('the end of an axis', () => {
  it('is only as exact as the ride is short', () => {
    expect([14_260, 9000, 48_700].map(formatEnd)).toStrictEqual(['14.3 km', '9 km', '49 km']);
  });
});

describe('start times', () => {
  it('name the days nearby by the calendar, not by hours', () => {
    expect(formatStart(at(2026, 4, 7, 6, 5), NOW)).toBe('Today, 06:05');
    expect(formatStart(at(2026, 4, 8, 0, 15), NOW)).toBe('Tomorrow, 00:15');
  });

  it('name other days by their date, with the year only when it differs', () => {
    expect(formatStart(at(2026, 4, 9, 15, 5), NOW)).toBe('Sat 9 May, 15:05');
    expect(formatStart(at(2027, 0, 1, 9, 0), NOW)).toContain('2027');
  });
});
