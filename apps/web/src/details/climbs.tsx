import type { Climb, Route } from '@odo/contract';
import type { JSX } from 'react';

import { DIFFICULTY_LABEL, formatMark, formatMetres, formatPercent } from '#web/lib/format.ts';

import { STEEPNESS_COLOR } from './look.ts';
import { Part } from './part.tsx';
import type { Focus } from './use-focus.ts';

/** How long a climb is next to the longest one, and how steep on the way up. */
const Steps = ({ climb, longest }: { readonly climb: Climb; readonly longest: number }): JSX.Element => {
  const length = climb.to - climb.from;
  return (
    <span className="flex min-w-0 flex-1" aria-hidden>
      <span
        className="flex h-2.5 min-w-3 overflow-hidden rounded-full"
        style={{ width: `${(length / longest) * 100}%` }}
      >
        {climb.pieces.map(({ from, to, steepness }) => (
          <span key={from} style={{ background: STEEPNESS_COLOR[steepness], flexGrow: to - from }} />
        ))}
      </span>
    </span>
  );
};

/** Every climb in the order of the ride. Tapping one takes the map and the graph there, and back again. */
export const Climbs = ({ route, focus }: { readonly route: Route; readonly focus: Focus }): JSX.Element => {
  const longest = Math.max(...route.climbs.map(({ from, to }) => to - from));
  return (
    <Part title="Climbs" text={route.texts.elevation} lens="climbs">
      {route.climbs.length === 0 ? null : (
        <ol className="-mx-3">
          {route.climbs.map((climb, index) => (
            <li key={climb.from}>
              <button
                type="button"
                aria-pressed={focus.climb === index}
                className="press flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 text-left hover:bg-canvas aria-pressed:bg-tint"
                onClick={() => {
                  focus.toggleClimb(index);
                }}
              >
                <span className="sr-only">Climb</span>
                <span className="numbers grid size-6 shrink-0 place-items-center rounded-full bg-ink text-[0.8125rem] font-bold text-white">
                  {index + 1}
                </span>
                <span className="numbers w-15 text-[0.9375rem] whitespace-nowrap">
                  <span className="sr-only">at </span>
                  {formatMark(climb.from)}
                </span>
                <Steps climb={climb} longest={longest} />
                <span className="sr-only">{DIFFICULTY_LABEL[climb.difficulty]}</span>
                <span className="numbers w-15 text-right text-[0.9375rem] whitespace-nowrap">
                  +{formatMetres(climb.ascent)}
                </span>
                <span className="numbers w-9 text-right text-[0.9375rem] text-muted">
                  {formatPercent(climb.averageGrade / 100)}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </Part>
  );
};
