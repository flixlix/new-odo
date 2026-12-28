import { describe, expect, it } from 'vite-plus/test';

import { atClock, onDay, startingFrom, timesOn, toLocalTime } from './when.ts';

const NOW = '2026-05-09T15:05';

describe('when a ride starts', () => {
  it('offers every quarter of an hour, and today only what is left of it', () => {
    expect(timesOn('2026-05-10T09:00', NOW)).toHaveLength(96);
    expect(timesOn(NOW, NOW).slice(0, 3)).toStrictEqual(['15:05', '15:15', '15:30']);
    expect(timesOn('2026-05-09T23:50', '2026-05-09T23:50')).toStrictEqual(['23:50']);
  });

  it('keeps a time in the list that is no full quarter', () => {
    expect(timesOn('2026-05-10T09:07', NOW).slice(36, 39)).toStrictEqual(['09:00', '09:07', '09:15']);
    expect(timesOn('2026-05-09T08:20', NOW)[0]).toBe('08:20');
  });

  it('keeps the time when the day changes, unless it has passed', () => {
    expect(onDay('2026-05-09T16:30', new Date(2026, 4, 12), NOW)).toBe('2026-05-12T16:30');
    expect(onDay('2026-05-12T08:00', new Date(2026, 4, 9), NOW)).toBe(NOW);
  });

  it('writes and changes times on the rider’s clock', () => {
    expect(toLocalTime(new Date(2026, 4, 9, 7, 5))).toBe('2026-05-09T07:05');
    expect(atClock(NOW, '18:45')).toBe('2026-05-09T18:45');
  });

  it('starts now when the planned time is long gone', () => {
    const now = new Date('2026-05-09T15:05:00Z');


    expect(new Date(startingFrom('2026-05-08T15:05:00Z', now))).toStrictEqual(now);
    expect(startingFrom('2026-05-09T14:50:00Z', now)).toBe('2026-05-09T14:50:00Z');
    expect(startingFrom('2026-05-10T09:00:00Z', now)).toBe('2026-05-10T09:00:00Z');
  });
});
