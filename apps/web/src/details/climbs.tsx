import type { Route } from '@odo/contract';
import type { JSX } from 'react';

import { Dots } from '#web/components/difficulty.tsx';
import { DIFFICULTY_LABEL, formatMark, formatMetres } from '#web/lib/format.ts';

import { Part } from './part.tsx';
import type { Focus } from './use-focus.ts';

/** Every climb in the order of the ride. Tapping one takes the map and the graph there, and back again. */
export const Climbs = ({ route, focus }: { readonly route: Route; readonly focus: Focus }): JSX.Element => (
  <Part title="Climbs" text={route.texts.elevation} lens="climbs">
    <ol className="-mx-3">
      {route.climbs.map((climb, index) => (
        <li key={climb.from}>
          <button
            type="button"
            aria-pressed={focus.climb === index}
            className="press flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 text-left transition-colors duration-150 aria-pressed:bg-tint"
            onClick={() => {
              focus.toggleClimb(index);
            }}
          >
            <span className="sr-only">Climb</span>
            <span className="numbers w-4 text-[14px] text-muted">{index + 1}</span>
            <span className="numbers min-w-0 flex-1 text-[14px]">at {formatMark(climb.from)}</span>
            <Dots difficulty={climb.difficulty} />
            <span className="sr-only">{DIFFICULTY_LABEL[climb.difficulty]}</span>
            <span className="numbers w-14 text-right text-[14px]">+{formatMetres(climb.ascent)}</span>
            <span className="numbers w-10 text-right text-[14px] text-muted">
              {Math.round(climb.averageGrade)} %
            </span>
          </button>
        </li>
      ))}
    </ol>
  </Part>
);
