import type { Route } from '@odo/contract';
import { guide } from '@odo/engine';
import type { Guidance } from '@odo/engine';
import { useEffect, useState } from 'react';

import { watchPosition } from './position.ts';
import type { Fix } from './position.ts';

export type Tracking = {
  readonly fix: Fix | null;
  readonly guidance: Guidance | null;
  readonly blocked: boolean;
  /** Whether the rider has been on the route yet. Before that they cannot have left it. */
  readonly joined: boolean;
};

export const useTracking = (route: Route): Tracking => {
  const [state, setState] = useState<Tracking>({
    blocked: false,
    fix: null,
    guidance: null,
    joined: false,
  });
  useEffect(() => {
    let at = 0;
    return watchPosition(
      (fix) => {
        const guidance = guide(route, fix, at);
        ({ at } = guidance);
        setState(({ joined }) => ({
          blocked: false,
          fix,
          guidance,
          joined: joined || !guidance.offRoute,
        }));
      },
      () => {
        setState((previous) => ({ ...previous, blocked: true }));
      },
    );
  }, [route]);
  return state;
};
