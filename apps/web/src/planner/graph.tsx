import { sampleElevation } from '@odo/engine';
import { useMemo } from 'react';
import type { JSX } from 'react';

import { LensSwitch } from '#web/details/lens-switch.tsx';
import type { Lens } from '#web/details/lens.ts';
import { Readout } from '#web/details/readout.tsx';
import { RideGraph } from '#web/details/ride-graph.tsx';

import { DayStrip } from './day-strip.tsx';
import type { PlannerState } from './use-planner.ts';

const NO_WIND = [] as const;
/** The numbers on this map belong to the points of the drawing, so the climbs go without. */
const UNNUMBERED = [] as const;
/** As tall while it is empty, so that the map keeps its place when the first line is drawn. */
const BOX =
  'h-64 shrink-0 overflow-hidden border-t border-line px-6 pt-3.5 pb-3 [@media(min-width:1800px)]:h-84';
const LENSES: readonly Lens[] = ['climbs', 'surface', 'roads', 'traffic', 'scenery', 'wind'];

const still = (): void => {
  // Nothing moves by itself in the editor.
};

/** The heights, the weather and the colours of the map, all on one axis. */
export const Graph = ({ planner }: { readonly planner: PlannerState }): JSX.Element | null => {
  const { drawing, focus, shown, startTime, weather } = planner;
  const { current, drawn } = drawing;
  const track = drawn?.route.track;
  const samples = useMemo(
    () => (track === undefined ? [] : sampleElevation(track, Math.max(50, (track.at(-1)?.[3] ?? 0) / 600))),
    [track],
  );
  const { lens, kind } = focus;
  const areas = useMemo(
    () => (shown.topics?.[lens].paints ?? []).filter((paint) => kind === null || paint.kind === kind),
    [shown.topics, lens, kind],
  );
  if (drawn === null || shown.topics === null) {
    return (
      <p className={`${BOX} grid place-items-center text-[0.9375rem] text-muted`}>
        The heights, the wind and the weather along your ride will show here.
      </p>
    );
  }
  const { route } = drawn;
  const part = focus.stretch ?? { from: 0, to: route.distance };
  const wind = weather?.conditions?.forecast?.windEffect ?? NO_WIND;
  return (
    <div className={`${BOX} space-y-2 transition-opacity duration-200 ${current ? '' : 'opacity-50'}`}>
      <div className="flex items-center gap-5">
        <LensSwitch
          lenses={wind.length > 0 ? LENSES : LENSES.slice(0, -1)}
          lens={lens}
          onLens={focus.showLens}
        />
        <Readout
          route={route}
          samples={samples}
          wind={wind}
          topics={shown.topics}
          startTime={startTime}
          focus={focus}
          preview={false}
          full
        />
      </div>
      {weather === null ? null : <DayStrip weather={weather} shown={part} />}
      <RideGraph
        samples={samples}
        shown={part}
        lens={lens}
        areas={areas}
        climbs={UNNUMBERED}
        wind={wind}
        wide
        cursor={focus.cursor}
        playing={false}
        onCursor={focus.point}
        onTouch={still}
        className="h-28 [@media(min-width:1800px)]:h-48"
      />
    </div>
  );
};
