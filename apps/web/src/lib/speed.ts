import type { Rider } from '@odo/contract';
import { expectedSpeed } from '@odo/engine';

export type SpeedRider = Pick<Rider, 'averageSpeed' | 'level' | 'bike'>;

/** What the rider says they average, or what odo expects of them. */
export const averageSpeedOf = (rider: SpeedRider): number =>
  rider.averageSpeed ?? Math.round(expectedSpeed(rider));
