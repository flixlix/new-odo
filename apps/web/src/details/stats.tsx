import type { RouteSummary } from '@odo/contract';
import { Hourglass, Mountain, Route as RouteIcon } from 'lucide-react';
import type { JSX, ReactNode } from 'react';

import { DifficultyDots } from '#web/components/difficulty.tsx';
import { formatDistance, formatDuration, formatMetres } from '#web/lib/format.ts';

const Stat = ({
  icon,
  label,
  value,
}: {
  readonly icon: ReactNode;
  readonly label: string;
  readonly value: string;
}): JSX.Element => (
  <div className="flex min-w-0 flex-1 flex-col items-center gap-2 px-1 not-first:border-l not-first:border-line">
    <dt className="grid h-7 place-items-center">
      {icon}
      <span className="sr-only">{label}</span>
    </dt>
    <dd className="numbers text-center text-[14px] whitespace-nowrap">{value}</dd>
  </div>
);

export const Stats = ({ route }: { readonly route: RouteSummary }): JSX.Element => (
  <section className="pb-6">
    <div className="mb-5 flex items-center justify-between">
      <h2 className="text-[26px] leading-none font-bold">Details</h2>
      <DifficultyDots difficulty={route.difficulty} labelFirst />
    </div>
    <dl className="flex">
      <Stat
        icon={<Hourglass className="size-6" aria-hidden />}
        label="Duration"
        value={formatDuration(route.duration)}
      />
      <Stat
        icon={<RouteIcon className="size-6" aria-hidden />}
        label="Distance"
        value={formatDistance(route.distance)}
      />
      <Stat
        icon={<Mountain className="size-6" aria-hidden />}
        label="Ascent"
        value={formatMetres(route.ascent)}
      />
      <Stat
        icon={
          <span className="text-[26px] leading-none font-medium" aria-hidden>
            Ø
          </span>
        }
        label="Average speed"
        value={`${Math.round(route.averageSpeed)} km/h`}
      />
    </dl>
  </section>
);
