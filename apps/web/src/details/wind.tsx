import type { WindHour } from '@odo/contract';
import { ArrowUp } from 'lucide-react';
import type { JSX } from 'react';

import { formatHour } from '#web/lib/format.ts';

/** How the wind turns and grows over the hours. The arrow points where it blows to. */
export const WindHours = ({ hours }: { readonly hours: readonly WindHour[] }): JSX.Element => (
  <div className="mt-3 border-t border-line pt-3">
    <h3 className="mb-2 text-[0.8125rem] text-muted">Hour by hour, in km/h</h3>
    <ul className="strip">
      {hours.map((hour) => (
        <li key={hour.time} className="flex w-15 shrink-0 grow snap-start flex-col items-center gap-0.5">
          <span className="numbers flex items-center gap-1 text-[1.0625rem] font-bold">
            <ArrowUp
              className="size-4.5 text-primary"
              strokeWidth={2.75}
              style={{ rotate: `${Math.round(hour.from + 180)}deg` }}
              aria-hidden
            />
            {Math.round(hour.speed)}
            <span className="sr-only"> from {hour.compass}</span>
          </span>
          <span className="numbers text-[0.8125rem] text-muted">{formatHour(hour.time)}</span>
        </li>
      ))}
    </ul>
  </div>
);
