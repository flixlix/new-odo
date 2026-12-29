import type { LatLon, Place, TrackPoint } from '@odo/contract';
import { ChevronDown, Sparkles } from 'lucide-react';
import { useState } from 'react';
import type { JSX } from 'react';

import { Knob, Problem, Spinner, Steady } from '#web/components/controls.tsx';
import { Stats } from '#web/details/stats.tsx';
import { useReading } from '#web/details/use-reading.ts';
import { Details } from '#web/screens/details.tsx';
import { PlaceSearch } from '#web/screens/place-search.tsx';

import { Facts, Insights } from './insights.tsx';
import { LoopCard } from './loop-card.tsx';
import { addPoint, removePoint, reversePlan, switchLeg } from './plan.ts';
import { PointsCard } from './points-card.tsx';
import { pinsOf } from './use-loops.ts';
import type { PlannerState } from './use-planner.ts';

const LAKE_CONSTANCE: LatLon = { lat: 47.85, lon: 9.01 };
const TABS = ['Plan', 'Details'] as const;
type Tab = (typeof TABS)[number];

const Tabs = ({ tab, onTab }: { readonly tab: Tab; readonly onTab: (tab: Tab) => void }): JSX.Element => (
  <div className="mx-5 mt-1 segments bg-recess [--inset:0.125rem]" role="tablist" aria-label="Ride">
    <Knob at={TABS.indexOf(tab)} of={TABS.length} />
    {TABS.map((value) => (
      <button
        key={value}
        type="button"
        role="tab"
        aria-selected={value === tab}
        className="press rounded-full px-5 py-2 text-[0.9375rem] text-muted hover:text-ink aria-selected:font-bold aria-selected:text-ink"
        onClick={() => {
          onTab(value);
        }}
      >
        <Steady>{value}</Steady>
      </button>
    ))}
  </div>
);

const Failure = ({ planner }: { readonly planner: PlannerState }): JSX.Element | null => {
  const { drawing, editor, files } = planner;
  const { failure } = drawing;
  if (failure === null) {
    return files.problem === null ? null : <Problem>{files.problem.message}</Problem>;
  }
  return (
    <Problem>
      <span className="block">{failure.error.message}</span>
      <span className="mt-2 flex gap-4 font-bold">
        <button
          type="button"
          className="underline underline-offset-2"
          onClick={() => {
            editor.change((plan) => switchLeg(plan, failure.leg));
          }}
        >
          Go straight there
        </button>
        <button type="button" className="underline underline-offset-2" onClick={editor.undo}>
          Undo
        </button>
      </span>
    </Problem>
  );
};

/** Open as long as there is nothing else to look at, and out of the way afterwards. */
const LoopFold = ({
  planner,
  drawn,
}: {
  readonly planner: PlannerState;
  readonly drawn: boolean;
}): JSX.Element => {
  const { editor, loops, preferences, setPreferences } = planner;
  const [wanted, setWanted] = useState<boolean | null>(null);
  const open = wanted ?? (!drawn || loops.found.length > 0);
  return (
    <section className="card px-5 py-2">
      <button
        type="button"
        aria-expanded={open}
        className="press flex min-h-12 w-full items-center gap-3 text-left"
        onClick={() => {
          setWanted(!open);
        }}
      >
        <Sparkles className="size-5 text-primary" aria-hidden />
        <span className="flex-1 font-bold">Let odo find a loop</span>
        <ChevronDown
          className={`size-5 text-muted transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>
      {open ? (
        <div className="pt-2 pb-3">
          <LoopCard
            preferences={preferences}
            onChange={setPreferences}
            places={Math.max(0, pinsOf(editor.plan).length - 1)}
            loops={loops.found}
            chosen={loops.chosen}
            busy={loops.busy}
            problem={loops.problem}
            onChoose={loops.choose}
            onFind={loops.find}
          />
        </div>
      ) : null}
    </section>
  );
};

/** Metres around a place that is shown for the first time, in degrees. */
const AROUND = 0.02;
const cornersOf = ({ lat, lon }: LatLon): TrackPoint[] => [
  [lon - AROUND, lat - AROUND, 0, 0],
  [lon + AROUND, lat + AROUND, 0, 1],
];

const PlanTab = ({
  planner,
  near,
}: {
  readonly planner: PlannerState;
  readonly near: LatLon;
}): JSX.Element => {
  const { drawing, editor, focus, mode, setStartTime, show, weather } = planner;
  const { current, detailed, drawn } = drawing;
  const { points } = editor.plan;
  const place = ({ label, lat, lon }: Place): void => {
    editor.change((plan) => addPoint(plan, { label, lat, lon }, mode));
    show([...(drawn?.route.track ?? []), ...cornersOf({ lat, lon })]);
  };
  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 pt-3 pb-6 fade-ends">
      <PlaceSearch near={near} label="Add a place by name" onPick={place} />
      <Failure planner={planner} />
      {drawn === null ? (
        <p className="px-1 pt-1 text-pretty text-muted">
          {points.length === 0
            ? 'Click on the map where you want to start, or search for the place.'
            : 'Click on the map to draw your ride point by point, or let odo find a loop from here.'}
        </p>
      ) : (
        <div
          className={`space-y-3 transition-opacity duration-200 ${current ? '' : 'opacity-50'}`}
          aria-busy={!detailed}
        >
          <Stats route={drawn.route} />
          {weather === null ? null : (
            <Insights
              weather={weather}
              onReverse={() => {
                editor.change(reversePlan);
              }}
              onStart={setStartTime}
            />
          )}
          <div className={detailed ? '' : 'opacity-50'}>
            <Facts drawn={drawn} lens={focus.lens} onLens={focus.showLens} />
          </div>
        </div>
      )}
      {points.length === 0 ? null : <LoopFold planner={planner} drawn={drawn !== null} />}
      {points.length === 0 ? null : (
        <PointsCard
          plan={editor.plan}
          marks={current ? (drawn?.joined.marks ?? null) : null}
          chosen={planner.chosen}
          onChoose={(index) => {
            planner.choose(planner.chosen === index ? null : index);
          }}
          onRemove={(index) => {
            planner.choose(null);
            editor.change((plan) => removePoint(plan, index));
          }}
        />
      )}
    </div>
  );
};

const DetailsTab = ({ planner }: { readonly planner: PlannerState }): JSX.Element => {
  const { drawing, focus, weather } = planner;
  const { drawn } = drawing;
  const reading = useReading(focus.read);
  return drawn === null || weather === null ? (
    <p className="min-h-0 flex-1 px-6 pt-4 text-muted">
      Everything about your ride will be here once it is drawn.
    </p>
  ) : (
    <Details
      route={drawn.route}
      conditions={weather.conditions}
      problem={weather.problem}
      onRetry={weather.retry}
      focus={focus}
      reading={reading}
      around={drawn.around}
      className="min-h-0 flex-1 fade-ends px-5 pt-3 pb-6"
    />
  );
};

export const Panel = ({
  planner,
  near,
}: {
  readonly planner: PlannerState;
  readonly near: LatLon | null;
}): JSX.Element => {
  const [tab, setTab] = useState<Tab>('Plan');
  return (
    <>
      <Tabs tab={tab} onTab={setTab} />
      {planner.files.opening ? (
        <div className="grid h-20 place-items-center text-primary">
          <Spinner />
        </div>
      ) : null}
      {tab === 'Plan' ? (
        <PlanTab planner={planner} near={near ?? LAKE_CONSTANCE} />
      ) : (
        <DetailsTab planner={planner} />
      )}
    </>
  );
};
