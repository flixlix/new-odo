import type { WindHour } from '@odo/contract';
import { ArrowUp } from 'lucide-react';
import type { JSX } from 'react';

/** How the wind turns and grows over the hours. */
export const WindHours = ({ hours }: { readonly hours: readonly WindHour[] }): JSX.Element => (
  <ul className="no-scrollbar relative flex overflow-x-auto overscroll-x-contain mt-4 rounded-2xl border border-line">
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
