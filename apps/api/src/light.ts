import type { RideLight, Route } from '@odo/contract';
import { describeLight, looksAlong } from '@odo/engine';

import type { Dependencies } from './context.ts';
import { orElse } from './or-else.ts';

/** Sun and shade along a ride, or `null` where the heights of the trees are not to be had. */
export const lightFor = async (
  { services }: Pick<Dependencies, 'services'>,
  { distance, duration, track }: Pick<Route, 'distance' | 'duration' | 'track'>,
  startTime: string,
): Promise<RideLight | null> => {
  const moving = { distance, duration, start: Date.parse(startTime) };
  const looks = looksAlong(track, moving);
  const land = await orElse(services.land(looks), null);
  return land === null ? null : describeLight(looks, land, moving);
};
