import type { Conditions, WindHour } from '@odo/contract';
import { ArrowUp } from 'lucide-react';
import type { JSX } from 'react';

import { Part } from './part.tsx';

const Directions = ({ hours }: { readonly hours: readonly WindHour[] }): JSX.Element => (
  <ul className="no-scrollbar relative flex overflow-x-auto overscroll-x-contain rounded-2xl border border-line">
    {hours.map((hour, index) => (
      <li
        key={hour.time}
        className={`flex w-[68px] shrink-0 grow flex-col items-center gap-2 py-4 ${index % 2 === 0 ? 'bg-[#eaf5f1]' : 'bg-white'}`}
      >
        {/* The arrow points where the wind blows to, the letters say where it comes from. */}
        <ArrowUp className="size-6" style={{ rotate: `${Math.round(hour.from + 180)}deg` }} aria-hidden />
        <span className="text-[13px]">
          <span className="sr-only">Wind from </span>
          {hour.compass}
        </span>
        <span className="numbers text-[17px]">{Math.round(hour.speed)}</span>
        <span className="numbers text-[13px] text-muted">{new Date(hour.time).getHours()} h</span>
      </li>
    ))}
  </ul>
);

/** The hours. Where the wind pushes and where it holds back is on the graph of the ride. */
export const Wind = ({ conditions }: { readonly conditions: Conditions }): JSX.Element | null =>
  conditions.forecast === null ? null : (
    <Part title="Wind (km/h)" text={conditions.forecast.windText}>
      <Directions hours={conditions.forecast.wind} />
    </Part>
  );
