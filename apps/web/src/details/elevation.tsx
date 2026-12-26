import type { Route } from '@odo/contract';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { JSX } from 'react';

import { DifficultyDots } from '#web/components/difficulty.tsx';
import { formatDistance, formatMetres } from '#web/lib/format.ts';

import { ElevationChart } from './elevation-chart.tsx';
import { Part } from './part.tsx';

export type Stretch = { readonly from: number; readonly to: number };

type ElevationProps = {
  readonly route: Route;
  readonly cursor: number | null;
  readonly onCursor: (at: number | null) => void;
  /** Tells the map which climb is open. */
  readonly onStretch: (stretch: Stretch | null) => void;
};

const Fact = ({ label, value }: { readonly label: string; readonly value: string }): JSX.Element => (
  <div>
    <dt className="text-sm text-muted">{label}</dt>
    <dd className="numbers mt-0.5 text-[15px]">{value}</dd>
  </div>
);

const ClimbDetails = ({
  route,
  selected,
  onSelect,
}: {
  readonly route: Route;
  readonly selected: number;
  readonly onSelect: (index: number) => void;
}): JSX.Element | null => {
  const climb = route.climbs[selected];
  if (climb === undefined) {
    return null;
  }
  const count = route.climbs.length;
  return (
    <div className="mt-5 rounded-3xl border border-line bg-white p-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label="Previous climb"
          className="press grid size-11 place-items-center rounded-full disabled:opacity-30"
          disabled={selected === 0}
          onClick={() => {
            onSelect(selected - 1);
          }}
        >
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <h3 className="font-bold" aria-live="polite">
          Climb {selected + 1}/{count}
        </h3>
        <button
          type="button"
          aria-label="Next climb"
          className="press grid size-11 place-items-center rounded-full disabled:opacity-30"
          disabled={selected === count - 1}
          onClick={() => {
            onSelect(selected + 1);
          }}
        >
          <ChevronRight className="size-5" aria-hidden />
        </button>
      </div>
      <dl className="mt-2 mb-4 grid grid-cols-2 gap-x-4 gap-y-3">
        <div>
          <dt className="text-sm text-muted">Difficulty</dt>
          <dd className="mt-1">
            <DifficultyDots difficulty={climb.difficulty} />
          </dd>
        </div>
        <Fact label="Distance" value={formatDistance(climb.to - climb.from)} />
        <Fact label="Total Asc." value={formatMetres(climb.ascent)} />
        <Fact label="Avg. Grade" value={`${climb.averageGrade.toFixed(1)} %`} />
      </dl>
      <ElevationChart
        track={route.track}
        climbs={[climb]}
        selected={0}
        from={climb.from}
        to={climb.to}
        className="h-44"
      />
    </div>
  );
};

export const Elevation = ({ route, cursor, onCursor, onStretch }: ElevationProps): JSX.Element => {
  const [selected, setSelected] = useState<number | null>(null);
  const select = (index: number | null): void => {
    setSelected(index);
    const climb = index === null ? undefined : route.climbs[index];
    onStretch(climb === undefined ? null : { from: climb.from, to: climb.to });
  };
  return (
    <Part
      title="Elevation"
      text={route.texts.elevation}
      action={
        route.climbs.length === 0 ? null : (
          <button
            type="button"
            aria-label="Show climbs"
            aria-expanded={selected !== null}
            className="press grid size-11 place-items-center rounded-full"
            onClick={() => {
              select(selected === null ? 0 : null);
            }}
          >
            <ChevronDown
              className={`size-6 transition-transform duration-200 ${selected === null ? '' : 'rotate-180'}`}
              aria-hidden
            />
          </button>
        )
      }
    >
      <ElevationChart
        track={route.track}
        climbs={route.climbs}
        selected={selected}
        cursor={cursor}
        onCursor={onCursor}
        onSelect={select}
      />
      {selected === null ? null : <ClimbDetails route={route} selected={selected} onSelect={select} />}
    </Part>
  );
};
