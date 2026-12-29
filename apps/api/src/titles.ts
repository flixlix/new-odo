import { nameRoute } from '@odo/engine';
import type { NameInput } from '@odo/engine';

import type { Dependencies } from './context.ts';
import { orElse } from './or-else.ts';
import { recentNames } from './route-store.ts';

/** A title written by a model where there is one, and put together from fixed words otherwise. */
export const titleFor = async (
  { database, services: { titles } }: Pick<Dependencies, 'database' | 'services'>,
  userId: string,
  ride: NameInput,
): Promise<string> => {
  const written =
    titles === null ? null : await orElse(titles(ride, await recentNames(database, userId)), null);
  return written ?? nameRoute(ride);
};
