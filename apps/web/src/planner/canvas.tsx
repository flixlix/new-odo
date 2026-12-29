import type { LatLon } from '@odo/contract';
import { Maximize2 } from 'lucide-react';
import type { JSX } from 'react';

import { EditorMap } from './editor-map.tsx';
import { Graph } from './graph.tsx';
import { STOP_OF } from './on-the-way.ts';
import type { Spot } from './on-the-way.ts';
import {
  EMPTY,
  addPoint,
  closeLoop,
  insertPoint,
  isLoop,
  movePoint,
  removePoint,
  reversePlan,
  switchLeg,
} from './plan.ts';
import { PointMenu } from './points-card.tsx';
import { ServiceBar, Toolbar } from './toolbar.tsx';
import type { PlannerState } from './use-planner.ts';
import { useShortcuts } from './use-shortcuts.ts';

const LAKE_CONSTANCE: LatLon = { lat: 47.85, lon: 9.01 };
const NO_WIND = [] as const;
const NO_MARKS = [] as const;
/** Every change to the line as a whole, and what to look for beside it. */
const Tools = ({ planner }: { readonly planner: PlannerState }): JSX.Element => {
  const { choose, drawing, editor, files, focus, mode, setMode } = planner;
  const { change, plan } = editor;
  const { drawn } = drawing;
  return (
    <div className="pointer-events-none absolute inset-x-4 top-4 flex items-start justify-between gap-3">
      <div className="space-y-2">
        <Toolbar
          canUndo={editor.canUndo}
          canRedo={editor.canRedo}
          points={plan.points.length}
          loop={isLoop(plan)}
          mode={mode}
          onUndo={() => {
            choose(null);
            editor.undo();
          }}
          onRedo={editor.redo}
          onReverse={() => {
            choose(null);
            change(reversePlan);
          }}
          onClose={() => {
            change((before) => closeLoop(before, mode));
          }}
          onClear={() => {
            choose(null);
            change(() => EMPTY);
          }}
          onFit={() => {
            focus.reset();
            planner.show([...(drawn?.route.track ?? [])]);
          }}
          onMode={setMode}
          onFile={files.open}
        />
        {focus.stretch === null ? null : (
          <button
            type="button"
            className="press pointer-events-auto flex h-9 items-center gap-2 rounded-full bg-white px-3.5 text-[0.875rem] font-bold shadow-float"
            onClick={focus.reset}
          >
            <Maximize2 className="size-4" aria-hidden /> Whole ride
          </button>
        )}
      </div>
      <ServiceBar
        missing={planner.missing}
        shown={planner.services}
        disabled={drawn === null}
        onToggle={planner.toggleService}
      />
    </div>
  );
};

/** The map to draw on, with its tools, and what the line is like below it. */
export const Canvas = ({
  planner,
  home,
}: {
  readonly planner: PlannerState;
  readonly home: LatLon | null;
}): JSX.Element => {
  const { choose, chosen, drawing, editor, focus, mode, shown, spots, weather } = planner;
  const { change, plan } = editor;
  const { current, drawn } = drawing;
  const { points } = plan;
  const track = current ? (drawn?.route.track ?? null) : null;
  const marks = drawn?.joined.marks ?? NO_MARKS;
  const remove = (): void => {
    if (chosen !== null) {
      choose(null);
      change((before) => removePoint(before, chosen));
    }
  };
  useShortcuts({
    onEscape: () => {
      choose(null);
      focus.reset();
    },
    onRedo: editor.redo,
    onRemove: remove,
    onUndo: () => {
      choose(null);
      editor.undo();
    },
  });
  const addSpot = ({ at, lat, lon, name, service }: Spot): void => {
    const next = marks.findIndex((mark) => mark > at);
    const stop = STOP_OF[service];
    change((before) =>
      insertPoint(
        before,
        next === -1 ? before.points.length - 1 : next,
        { label: name, lat, lon, ...(stop === undefined ? {} : { stop }) },
        'road',
      ),
    );
  };
  const effects = weather?.conditions?.forecast?.windEffect ?? NO_WIND;
  return (
    <section aria-label="Map and heights" className="flex min-h-0 flex-col bg-white">
      <div className="relative min-h-0 flex-1">
        <EditorMap
          plan={plan}
          lines={shown.lines}
          waiting={shown.waiting}
          track={track}
          marks={marks}
          center={points[0] ?? home ?? LAKE_CONSTANCE}
          frame={planner.frame}
          cursor={shown.cursor}
          spots={current ? spots : []}
          wind={focus.lens === 'wind' && current ? { effects, from: shown.windFrom } : null}
          chosen={chosen}
          menu={
            chosen === null ? null : (
              <PointMenu
                plan={plan}
                index={chosen}
                mark={current ? marks[chosen] : undefined}
                onRemove={remove}
                onStraight={() => {
                  change((before) => switchLeg(before, chosen - 1));
                }}
              />
            )
          }
          onPoint={focus.point}
          onAdd={(place) => {
            change((before) => addPoint(before, place, mode));
          }}
          onInsert={(leg, place) => {
            change((before) =>
              insertPoint(before, leg + 1, place, before.legs[leg]?.mode === 'straight' ? 'straight' : mode),
            );
          }}
          onMove={(index, place) => {
            change((before) => movePoint(before, index, place));
          }}
          onChoose={choose}
          onSpot={addSpot}
        />
        <Tools planner={planner} />
      </div>
      <Graph planner={planner} />
    </section>
  );
};
