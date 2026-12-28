import { toOffsetTime } from './format.ts';

/** Minutes between two times to choose from. */
const STEP = 15;
const TIMES = Array.from({ length: (24 * 60) / STEP }, (_, index) => {
  const minutes = index * STEP;
  return [Math.floor(minutes / 60), minutes % 60].map((part) => String(part).padStart(2, '0')).join(':');
});

/** A time on the rider's clock, like `2026-05-09T15:05`. */
export const toLocalTime = (date: Date): string => toOffsetTime(date).slice(0, 16);

const dayOf = (value: string): string => value.slice(0, 10);

export const clockOf = (value: string): string => value.slice(11, 16);

/** The times to choose from on the day of `value`. Today starts with now, because nobody can leave earlier. */
export const timesOn = (value: string, now: string): string[] => {
  const today = dayOf(value) === dayOf(now);
  const times = today ? [clockOf(now), ...TIMES.filter((time) => time > clockOf(now))] : TIMES;
  // The time that is set stays in the list, even when it is not a full quarter.
  return [...new Set([...times, clockOf(value)])].toSorted();
};

export const atClock = (value: string, clock: string): string => `${dayOf(value)}T${clock}`;

/** The same time on another day, or now where that has passed already. */
export const onDay = (value: string, day: Date, now: string): string => {
  const next = atClock(toLocalTime(day), clockOf(value));
  return next < now && dayOf(next) === dayOf(now) ? now : next;
};

/** Milliseconds after which a start that has passed is no longer the one a rider means. */
const LATE = 30 * 60_000;

/** The planned start, or now for a ride that was planned for a day gone by. */
export const startingFrom = (planned: string, now = new Date()): string =>
  Date.parse(planned) < now.getTime() - LATE ? toOffsetTime(now) : planned;
