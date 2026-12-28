import type { RouteSummary } from '@odo/contract';
import type { JSX, ReactNode } from 'react';

import { Amount } from '#web/components/amount.tsx';
import { Dots } from '#web/components/difficulty.tsx';
import { DIFFICULTY_LABEL, formatDistance, formatDuration, formatMetres } from '#web/lib/format.ts';

const Stat = ({ label, children }: { readonly label: string; readonly children: ReactNode }): JSX.Element => (
  <div className="flex flex-col-reverse gap-0.5">
    <dt className="text-[0.8125rem] text-muted">{label}</dt>
    <dd className="flex h-7 items-center text-[1.3125rem]">{children}</dd>
  </div>
);

/** The four numbers that decide whether this ride fits the day. */
export const Stats = ({ route }: { readonly route: RouteSummary }): JSX.Element => (
  <dl className="flex justify-between gap-3 px-1 pt-1 pb-2">
    <Stat label="Time">
      <Amount>{formatDuration(route.duration)}</Amount>
    </Stat>
    <Stat label="Distance">
      <Amount>{formatDistance(route.distance)}</Amount>
    </Stat>
    <Stat label="Climbing">
      <Amount>{formatMetres(route.ascent)}</Amount>
    </Stat>
    <Stat label={DIFFICULTY_LABEL[route.difficulty]}>
      <span className="sr-only">Difficulty</span>
      <Dots difficulty={route.difficulty} />
    </Stat>
  </dl>
);
