import type { Bike, Calibration, Difficulty, Rider, RiderLevel, Terrain, TerrainSpan } from '@odo/contract';

export type RiderModel = {
  readonly level: RiderLevel;
  readonly bike: Bike;
  readonly calibration: Calibration;
};

export const UNCALIBRATED: Calibration = {
  capacity: 1,
  rides: 0,
  speed: 1,
  trafficTolerance: 0,
  unpavedTaste: 0,
};

export const riderModel = (
  rider: Pick<Rider, 'level' | 'bike' | 'calibration'>,
  bike: Bike | null,
): RiderModel => ({
  bike: bike ?? rider.bike,
  calibration: rider.calibration,
  level: rider.level,
});

/** Speed on flat asphalt without wind, in km/h, for a ride of a couple of hours. */
const FLAT_SPEED: Readonly<Record<RiderLevel, number>> = {
  advanced: 26,
  beginner: 17,
  expert: 31,
  intermediate: 21,
};

const BIKE_FACTOR: Readonly<Record<Bike, number>> = {
  city: 0.86,
  ebike: 1.05,
  gravel: 1,
  mountain: 0.86,
  road: 1.1,
};

/** Metres climbed in an hour of doing nothing else. */
const CLIMB_RATE: Readonly<Record<RiderLevel, number>> = {
  advanced: 850,
  beginner: 380,
  expert: 1150,
  intermediate: 600,
};

/** Kilometres of effort that count as a big day. */
const CAPACITY: Readonly<Record<RiderLevel, number>> = {
  advanced: 140,
  beginner: 45,
  expert: 210,
  intermediate: 85,
};

const terrainFactor = (terrain: Terrain, bike: Bike): number => {
  const loose = bike === 'road' ? 0.62 : 0.84;
  switch (terrain) {
    case 'asphalt': {
      return 1;
    }
    case 'gravel': {
      return bike === 'mountain' ? 0.94 : loose;
    }
    case 'dirt': {
      return bike === 'mountain' ? 0.88 : loose - 0.12;
    }
    case 'cobblestones': {
      return 0.75;
    }
    case 'unknown': {
      return 0.92;
    }
    default: {
      return terrain satisfies never;
    }
  }
};

export const flatSpeed = (rider: RiderModel): number =>
  FLAT_SPEED[rider.level] * BIKE_FACTOR[rider.bike] * rider.calibration.speed;

const climbRate = (rider: RiderModel): number =>
  CLIMB_RATE[rider.level] * rider.calibration.speed * (rider.bike === 'ebike' ? 1.9 : 1);

/** Riding time in seconds. */
export const estimateDuration = (
  rider: RiderModel,
  terrain: readonly TerrainSpan[],
  ascent: number,
): number => {
  const speed = flatSpeed(rider);
  const rolling = terrain.reduce(
    (hours, span) => hours + (span.to - span.from) / 1000 / (speed * terrainFactor(span.kind, rider.bike)),
    0,
  );
  return Math.round((rolling + ascent / climbRate(rider)) * 3600);
};

/** The distance in metres this rider covers in a given time, before a route exists. */
export const distanceForDuration = (rider: RiderModel, minutes: number, ascentPerKm: number): number => {
  const hoursPerKm = 1 / (flatSpeed(rider) * 0.93) + ascentPerKm / climbRate(rider);
  return (minutes / 60 / hoursPerKm) * 1000;
};

const DIFFICULTIES: readonly (readonly [number, Difficulty])[] = [
  [0.35, 'easy'],
  [0.62, 'moderate'],
  [0.9, 'demanding'],
  [1.3, 'hard'],
];

/** The same route can be moderate for one rider and extreme for another. */
export const difficultyFor = (
  rider: RiderModel,
  distance: number,
  ascent: number,
  unpavedShare: number,
): Difficulty => {
  const effortKm = (distance / 1000) * (1 + unpavedShare * 0.15) + ascent / 28;
  const assistance = rider.bike === 'ebike' ? 1.6 : 1;
  const load = effortKm / (CAPACITY[rider.level] * rider.calibration.capacity * assistance);
  return DIFFICULTIES.find(([limit]) => load < limit)?.[1] ?? 'extreme';
};
