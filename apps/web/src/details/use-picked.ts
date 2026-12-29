import type { Route } from '@odo/contract';
import { useMemo } from 'react';

import type { Paint, Topics } from './lens.ts';
import type { Focus } from './use-focus.ts';

/** The coloured stretches of the topic that the rider looks at, or only those they asked for. */
export const usePicked = (route: Pick<Route, 'climbs'>, topics: Topics, focus: Focus): readonly Paint[] => {
  const { lens, kind, climb, stretch } = focus;
  // What is a speck on the whole ride can be what someone is looking for.
  const close = kind !== null || stretch !== null;
  return useMemo(() => {
    const only = climb === null ? undefined : route.climbs[climb];
    return topics[lens][close ? 'exact' : 'paints'].filter(
      (paint) =>
        (kind === null || paint.kind === kind) &&
        (only === undefined || (paint.from >= only.from - 1 && paint.to <= only.to + 1)),
    );
  }, [route, topics, lens, kind, climb, close]);
};
