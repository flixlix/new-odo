import type { Climb, Route } from '@odo/contract';
import { useMemo, useState } from 'react';
import type { JSX } from 'react';

import { DIFFICULTY_LABEL, formatMark, formatMetres, formatPercent } from '#web/lib/format.ts';

import { STEEPNESS_COLOR } from './look.ts';
import { Part } from './part.tsx';
import type { Focus } from './use-focus.ts';

/** This many of the greatest climbs show at first, unless that would hide only one. */
const FIRST = 5;

/** Metres above the foot of a climb at the start of each piece, and at the top. */
const heightsOf = ({ pieces }: Climb): readonly number[] => {
  const heights = [0];
  for (const { from, grade, to } of pieces) {
    heights.push((heights.at(-1) ?? 0) + ((to - from) * grade) / 100);
  }
  return heights;
};

/** The shape of a climb, drawn to the same scale as the others in the list, so that a glance compares them. */
const Slope = ({
  climb,
  longest,
  highest,
}: {
  readonly climb: Climb;
  readonly longest: number;
  readonly highest: number;
}): JSX.Element => {
  const heights = heightsOf(climb);
  return (
    <svg
      viewBox={`0 0 ${longest} ${highest}`}
      preserveAspectRatio="none"
      className="h-7 min-w-0 flex-1 -scale-y-100 overflow-visible border-t border-line"
      aria-hidden
    >
      {climb.pieces.map(({ from, steepness, to }, index) => {
        const [left, right] = [from - climb.from, to - climb.from];
        return (
          <polygon
            key={from}
            points={`${left},0 ${left},${heights[index] ?? 0} ${right},${heights[index + 1] ?? 0} ${right},0`}
            fill={STEEPNESS_COLOR[steepness]}
          />
        );
      })}
    </svg>
  );
};

/** The greatest climbs, still in the order of the ride. */
const greatest = (climbs: readonly Climb[]): ReadonlySet<Climb> =>
  new Set(climbs.toSorted((a, b) => b.ascent - a.ascent).slice(0, FIRST));

/** Every climb in the order of the ride. Tapping one takes the map and the graph there, and back again. */
export const Climbs = ({ route, focus }: { readonly route: Route; readonly focus: Focus }): JSX.Element => {
  const [all, setAll] = useState(route.climbs.length <= FIRST + 1);
  const longest = Math.max(...route.climbs.map(({ from, to }) => to - from));
  const highest = Math.max(...route.climbs.map(({ ascent }) => ascent));
  const first = useMemo(() => greatest(route.climbs), [route]);
  return (
    <Part title="Climbs" text={route.texts.elevation} lens="climbs">
      {route.climbs.length === 0 ? null : (
        <ol className="-mx-3">
          {route.climbs.map((climb, index) => (
            <li hidden={!all && !first.has(climb)} key={climb.from}>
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
                <span className="numbers w-20 shrink-0 text-[0.9375rem] whitespace-nowrap">
                  {climb.from < 50 ? 'at the start' : `at ${formatMark(climb.from)}`}
                </span>
                <Slope climb={climb} longest={longest} highest={highest} />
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
      {all ? null : (
        <button
          type="button"
          className="press -mb-3 h-11 w-full rounded-2xl text-[0.9375rem] font-bold text-primary hover:bg-canvas"
          onClick={() => {
            setAll(true);
          }}
        >
          Show all {route.climbs.length} climbs
        </button>
      )}
    </Part>
  );
};
