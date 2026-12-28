import type {
  Moment,
  Onboarding,
  Priority,
  RideWishes,
  RouteProfile,
  RouteProfileInput,
  SurfacePreference,
} from '@odo/contract';

const SURFACES: Readonly<Record<Onboarding['bike'], SurfacePreference>> = {
  city: 'paved',
  ebike: 'mixed',
  gravel: 'mixed',
  mountain: 'unpaved',
  road: 'paved',
};

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const WORKDAYS = [1, 2, 3, 4, 5];
const WEEKEND = [0, 6];

/** The four profiles from the original design, tuned to the onboarding answers. */
export const defaultProfiles = (answers: Onboarding): RouteProfileInput[] => {
  const surface = answers.avoid.includes('gravel') ? 'paved' : SURFACES[answers.bike];
  const quiet = answers.avoid.includes('traffic') || answers.priorities.includes('safety');
  const base: RideWishes = {
    bike: null,
    direction: 'any',
    elevation: 'rolling',
    length: { by: 'duration', minutes: answers.usualMinutes },
    quiet,
    stop: 'none',
    surface,
  };
  const wants = (stop: 'cafe' | 'viewpoint', priority: Priority): RideWishes['stop'] =>
    answers.priorities.includes(priority) ? stop : 'none';
  const minutes = (factor: number): RideWishes['length'] => ({
    by: 'duration',
    minutes: Math.max(20, Math.min(900, Math.round((answers.usualMinutes * factor) / 5) * 5)),
  });
  return [
    {
      color: '#2b9671',
      moment: { days: WORKDAYS, fromHour: 16, toHour: 22 },
      name: 'Chill Ride',
      wishes: { ...base, elevation: 'flat', quiet: true, stop: wants('cafe', 'cafes') },
    },
    {
      color: '#9dcae8',
      moment: { days: EVERY_DAY, fromHour: 11, toHour: 16 },
      name: 'Go for a swim',
      wishes: { ...base, elevation: 'flat', length: minutes(1.1), stop: 'swim' },
    },
    {
      color: '#fe7e3d',
      moment: { days: WORKDAYS, fromHour: 5, toHour: 11 },
      name: 'Fast & Flat',
      wishes: { ...base, elevation: 'flat', length: minutes(1.25), quiet: false, surface: 'paved' },
    },
    {
      color: '#5f5b6d',
      // Still there for a brave day, but not the first thing for somebody who avoids climbs.
      moment: answers.avoid.includes('climbs') ? null : { days: WEEKEND, fromHour: 5, toHour: 14 },
      name: 'Most elevation',
      wishes: { ...base, elevation: 'max', length: minutes(1.5), stop: wants('viewpoint', 'viewpoints') },
    },
  ];
};

const fits = (moment: Moment | null, day: number, hour: number): boolean =>
  moment !== null && moment.days.includes(day) && hour >= moment.fromHour && hour < moment.toHour;

/** May to September. Lakes are only known in Europe, so the other half of the world needs no season of its own. */
const isSwimSeason = (now: Date): boolean => now.getMonth() >= 4 && now.getMonth() <= 8;

const width = (moment: Moment | null): number =>
  moment === null ? Number.POSITIVE_INFINITY : moment.days.length * (moment.toHour - moment.fromHour);

/** The profile whose moment is now comes first; the narrower moment wins a tie. */
export const orderForMoment = (profiles: readonly RouteProfile[], now: Date): RouteProfile[] => {
  const [first] = profiles
    .filter(
      ({ moment, wishes }) =>
        fits(moment, now.getDay(), now.getHours()) && (wishes.stop !== 'swim' || isSwimSeason(now)),
    )
    .toSorted((a, b) => width(a.moment) - width(b.moment));
  const rest = profiles
    .toSorted((a, b) => a.position - b.position)
    .filter((profile) => profile.id !== first?.id);
  return first === undefined ? rest : [first, ...rest];
};
