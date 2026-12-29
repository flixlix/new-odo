import type { RideWishes, SearchStep } from '@odo/contract';
import { useEffect, useMemo, useState } from 'react';
import type { JSX } from 'react';

import { loopsOf, pathOf, wordsFor } from '#web/lib/search.ts';

/** Stands in until odo has a loop to show. */
const SOME_LOOP =
  'M16 50C4 34 12 12 32 10C46 8 50 20 62 14C76 6 96 10 98 28C100 42 86 44 84 54C82 68 60 72 44 66C32 62 24 62 16 50Z';

/** Milliseconds after which the rider wants to know that odo is still at it. */
const LONG = 9000;

/** A loop with a rider on it. A real one is drawn from its start, as if with a pen. */
const Loop = ({
  path,
  color,
  drawn,
}: {
  readonly path: string;
  readonly color: string;
  readonly drawn: boolean;
}): JSX.Element => (
  <g className={drawn ? 'loop-drawn' : ''}>
    <path d={path} pathLength={100} className="loop-way" stroke="#dbe2dc" strokeWidth="4" />
    <g className="loop-ride">
      <path d={path} pathLength={100} className="loop-trail" stroke={color} strokeWidth="4" />
      <path d={path} pathLength={100} className="loop-rider" stroke="white" strokeWidth="14" />
      <path d={path} pathLength={100} className="loop-rider" stroke={color} strokeWidth="9" />
    </g>
  </g>
);

/** Says so when a step takes long, which is up to the routing service. */
const Words = ({
  children,
  routing,
}: {
  readonly children: string;
  /** Whether odo waits for the routing service, and not for its turn. */
  readonly routing: boolean;
}): JSX.Element => {
  const [long, setLong] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setLong(true);
    }, LONG);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  const words = long && routing ? 'Still working out the roads' : children;
  return (
    <p
      key={words}
      className="phrase numbers max-w-full truncate px-5 text-[0.9375rem] text-muted"
      aria-hidden
    >
      {words}
    </p>
  );
};

/** The loops that odo tries, one after the other, for as long as it searches. */
export const Searching = ({
  wishes,
  color,
  steps,
}: {
  readonly wishes: RideWishes;
  readonly color: string;
  readonly steps: readonly SearchStep[];
}): JSX.Element => {
  const paths = useMemo(() => [SOME_LOOP, ...loopsOf(steps).map(({ track }) => pathOf(track))], [steps]);
  const latest = paths.length - 1;
  return (
    <output
      aria-label="Looking for a ride"
      className="flex min-h-32 w-full flex-1 flex-col items-center justify-center gap-2 pb-3"
    >
      <svg
        viewBox="0 0 106 78"
        className="h-22"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        {paths.map((path, index) =>
          // The one before is still there to fade away.
          index < latest - 1 ? null : (
            // A loop never changes its place among the others.
            // oxlint-disable-next-line react/no-array-index-key
            <g key={index} className={`loop ${index < latest ? 'opacity-0' : ''}`}>
              <Loop path={path} color={color} drawn={index > 0} />
            </g>
          ),
        )}
      </svg>
      <Words key={steps.length} routing={steps.at(-1)?.step === 'try'}>
        {wordsFor(steps, wishes.stop)}
      </Words>
    </output>
  );
};
