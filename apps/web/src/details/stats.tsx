import type { RouteSummary } from '@odo/contract';
import type { JSX, ReactNode } from 'react';

import { Dots } from '#web/components/difficulty.tsx';
import { DIFFICULTY_LABEL, formatDistance, formatDuration, formatMetres } from '#web/lib/format.ts';

const Stat = ({ label, children }: { readonly label: string; readonly children: ReactNode }): JSX.Element => (
  <div className="flex flex-col-reverse gap-0.5">
    <dt className="text-[13px] text-muted">{label}</dt>
    <dd className="numbers flex h-6 items-center text-[17px] whitespace-nowrap">{children}</dd>
  </div>
);

/** The four numbers that decide whether this ride fits the day. */
export const Stats = ({ route }: { readonly route: RouteSummary }): JSX.Element => (
  <dl className="flex justify-between gap-3 pb-5">
    <Stat label="Time">{formatDuration(route.duration)}</Stat>
    <Stat label="Distance">{formatDistance(route.distance)}</Stat>
    <Stat label="Climbing">{formatMetres(route.ascent)}</Stat>
    <Stat label={DIFFICULTY_LABEL[route.difficulty]}>
      <span className="sr-only">Difficulty</span>
      <Dots difficulty={route.difficulty} />
    </Stat>
  </dl>
);
