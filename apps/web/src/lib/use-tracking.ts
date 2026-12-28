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
    // Until the rider is on the route, the nearest point of a loop may as well be its end.
    let at = 0;
    let joined = false;
    return watchPosition(
      (fix) => {
        const guidance = guide(route, fix, at);
        joined ||= !guidance.offRoute;
        at = joined ? guidance.at : 0;
        setState({ blocked: false, fix, guidance, joined });
      },
      () => {
        setState((previous) => ({ ...previous, blocked: true }));
      },
    );
  }, [route]);
  return state;
};
