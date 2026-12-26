import type { Conditions, WindEffect, WindHour } from '@odo/contract';
import { colors } from '@odo/map-style';
import { ArrowUp } from 'lucide-react';
import { useId, useState } from 'react';
import type { JSX } from 'react';

import { Segmented } from '#web/components/controls.tsx';
import { formatKilometres } from '#web/lib/format.ts';

import { Part } from './part.tsx';

const VIEWS = [
  { label: 'Direction', value: 'direction' },
  { label: 'Effect', value: 'effect' },
] as const;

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

const extremes = (effects: readonly WindEffect[]): readonly WindEffect[] => {
  const [strongest] = effects.toSorted((a, b) => b.effect - a.effect);
  const [weakest] = effects.toSorted((a, b) => a.effect - b.effect);
  return [strongest, weakest].filter(
    (entry): entry is WindEffect => entry !== undefined && Math.abs(entry.effect) >= 2,
  );
};

/** Green above the line pushes, red below it holds back. */
const Effects = ({ effects }: { readonly effects: readonly WindEffect[] }): JSX.Element => {
  const id = useId();
  const distance = effects.at(-1)?.at ?? 1;
  const limit = Math.max(8, ...effects.map(({ effect }) => Math.abs(effect))) * 1.35;
  const x = (at: number): number => (at / distance) * 100;
  const y = (effect: number): number => 50 - (effect / limit) * 50;
  const line = effects.map(({ at, effect }) => `${x(at).toFixed(2)},${y(effect).toFixed(2)}`).join(' ');
  return (
    <div>
      <div className="relative h-44">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full"
          role="img"
          aria-label="Tailwind and headwind along the route"
        >
          <clipPath id={`${id}-tail`}>
            <rect x="0" y="0" width="100" height="50" />
          </clipPath>
          <clipPath id={`${id}-head`}>
            <rect x="0" y="50" width="100" height="50" />
          </clipPath>
          <polygon
            points={`0,50 ${line} 100,50`}
            fill={colors.tailwind}
            opacity="0.3"
            clipPath={`url(#${id}-tail)`}
          />
          <polygon
            points={`0,50 ${line} 100,50`}
            fill={colors.headwind}
            opacity="0.3"
            clipPath={`url(#${id}-head)`}
          />
          <line x1="0" x2="100" y1="50" y2="50" stroke="#b9c3bf" vectorEffect="non-scaling-stroke" />
          <polyline
            points={line}
            fill="none"
            stroke={colors.text}
            strokeWidth="2"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {extremes(effects).map(({ at, effect }) => (
          <span
            key={at}
            className="numbers absolute rounded-md bg-white px-1.5 py-0.5 text-[12px] shadow-[0_1px_3px_rgb(26_26_26/0.16)]"
            style={{
              color: effect > 0 ? '#1f7a37' : colors.danger,
              left: `${Math.max(6, Math.min(94, x(at)))}%`,
              top: `${y(effect)}%`,
              translate: effect > 0 ? '-50% -125%' : '-50% 25%',
            }}
          >
            {effect > 0 ? '+' : '−'}
            {Math.abs(Math.round(effect))}
          </span>
        ))}
        <span className="absolute top-0 left-0 text-[12px] text-muted">Tailwind</span>
        <span className="absolute bottom-0 left-0 text-[12px] text-muted">Headwind</span>
      </div>
      <div className="numbers mt-1 flex justify-between text-[11px] text-muted" aria-hidden>
        <span>0 km</span>
        <span>{formatKilometres(distance)} km</span>
      </div>
    </div>
  );
};

export const Wind = ({ conditions }: { readonly conditions: Conditions }): JSX.Element | null => {
  const [view, setView] = useState<'direction' | 'effect'>('direction');
  const name = useId();
  if (conditions.forecast === null) {
    return null;
  }
  return (
    <Part title="Wind (km/h)" text={conditions.forecast.windText}>
      <Segmented name={name} label="Show wind by" options={VIEWS} value={view} onChange={setView} />
      <div className="mt-4">
        {view === 'direction' ? (
          <Directions hours={conditions.forecast.wind} />
        ) : (
          <Effects effects={conditions.forecast.windEffect} />
        )}
      </div>
    </Part>
  );
};
