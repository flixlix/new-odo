import type { WindHour } from '@odo/contract';
import { ArrowUp } from 'lucide-react';
import type { JSX } from 'react';

import { formatHour } from '#web/lib/format.ts';

/** How the wind turns and grows over the hours. */
export const WindHours = ({ hours }: { readonly hours: readonly WindHour[] }): JSX.Element => (
  <ul className="strip mt-4 border-t border-line pt-4">
    {hours.map((hour) => (
      <li key={hour.time} className="flex w-15 shrink-0 grow snap-start flex-col items-center gap-1.5">
        {/* The arrow points where the wind blows to, the letters say where it comes from. */}
        <ArrowUp
          className="size-6 text-primary"
          strokeWidth={2.5}
          style={{ rotate: `${Math.round(hour.from + 180)}deg` }}
          aria-hidden
        />
        <span className="text-[0.8125rem]">
          <span className="sr-only">Wind from </span>
          {hour.compass}
        </span>
        <span className="numbers text-[1.0625rem] font-bold">
          {Math.round(hour.speed)}
          <span className="ml-0.5 text-[0.6875rem] font-medium text-muted">km/h</span>
        </span>
        <span className="numbers text-[0.8125rem] text-muted">{formatHour(hour.time)}</span>
      </li>
    ))}
  </ul>
);
