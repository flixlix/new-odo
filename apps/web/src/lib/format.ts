import type { Difficulty, RoadType, Terrain } from '@odo/contract';

const pad = (value: number): string => String(value).padStart(2, '0');

export const formatDuration = (seconds: number): string => {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(minutes / 60);
  if (hours === 0) {
    return `${minutes} min`;
  }
  return minutes % 60 === 0 ? `${hours} h` : `${hours} h ${minutes % 60} min`;
};

/** Below ten kilometres the first decimal matters. */
export const formatKilometres = (metres: number): string => {
  const kilometres = metres / 1000;
  return kilometres < 10 ? String(Math.round(kilometres * 10) / 10) : String(Math.round(kilometres));
};

export const formatDistance = (metres: number): string =>
  metres < 1000 ? `${Math.round(metres / 10) * 10} m` : `${formatKilometres(metres)} km`;

/** A point along the way, always with one decimal, so that a list of them lines up. */
export const formatMark = (metres: number): string => `${(metres / 1000).toFixed(1)} km`;

export const formatRange = (from: number, to: number): string => {
  const [start, end] = [formatKilometres(from), formatKilometres(to)];
  return start === end ? `${start} km` : `${start}–${end} km`;
};

export const formatMetres = (metres: number): string => `${Math.round(metres)} m`;

export const formatPercent = (share: number): string =>
  share > 0 && share < 0.01 ? '<1%' : `${Math.round(share * 100)}%`;

export const formatClock = (time: string): string => {
  const date = new Date(time);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/** The full hour, for columns of a forecast. */
export const formatHour = (time: string): string => `${pad(new Date(time).getHours())}:00`;

const midnight = (date: Date): number =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** Like "Today, 15:05" or "Sat, 9 May, 15:05". The year only shows when it is another one. */
export const formatStart = (time: string, now = new Date()): string => {
  const date = new Date(time);
  const days = Math.round((midnight(date) - midnight(now)) / 86_400_000);
  const day =
    days === 0 || days === 1
      ? ['Today', 'Tomorrow'][days]
      : date.toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          weekday: 'short',
          ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
        });
  return `${day}, ${formatClock(time)}`;
};

/** An ISO time with this device's offset, so the server knows the hour on the rider's clock. */
export const toOffsetTime = (date: Date): string => {
  const offset = -date.getTimezoneOffset();
  const sign = offset < 0 ? '-' : '+';
  const local = new Date(date.getTime() + offset * 60_000).toISOString().slice(0, 19);
  return `${local}${sign}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`;
};

/** The value format of `<input type="datetime-local">`. */
export const toInputTime = (time: string): string => toOffsetTime(new Date(time)).slice(0, 16);

export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'moderate', 'demanding', 'hard', 'extreme'];

export const DIFFICULTY_LABEL: Readonly<Record<Difficulty, string>> = {
  demanding: 'Demanding',
  easy: 'Easy',
  extreme: 'Extreme',
  hard: 'Hard',
  moderate: 'Moderate',
};

export const TERRAIN_LABEL: Readonly<Record<Terrain, string>> = {
  asphalt: 'Asphalt',
  cobblestones: 'Cobblestones',
  dirt: 'Dirt',
  gravel: 'Gravel',
  unknown: 'Unknown',
};

export const ROAD_LABEL: Readonly<Record<RoadType, string>> = {
  backroad: 'Backroad',
  country_road: 'Country road',
  cycleway: 'Cycleway',
  path: 'Path',
  street: 'Street',
};

/** The end of an axis, which gives the numbers before it their unit. */
export const formatEnd = (metres: number): string => {
  const km = metres / 1000;
  return `${km < 20 ? Math.round(km * 10) / 10 : Math.round(km)} km`;
};
