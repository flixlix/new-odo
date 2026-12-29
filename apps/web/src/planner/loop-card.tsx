import type { Direction, RideWishes } from '@odo/contract';
import { ascentAndDescent, sampleElevation, trackLength } from '@odo/engine';
import type { Taste } from '@odo/engine';
import {
  Bike,
  ChevronDown,
  Gauge,
  Leaf,
  RefreshCw,
  TreePine,
  TriangleAlert,
  Waves,
  Wind,
} from 'lucide-react';
import { useState } from 'react';
import type { JSX } from 'react';

import { Compass } from '#web/components/compass.tsx';
import { Button, Chips, Problem, Segmented, Slider, TextButton } from '#web/components/controls.tsx';
import type { Option } from '#web/components/controls.tsx';
import { formatDistance, formatMetres, formatPercent } from '#web/lib/format.ts';
import { ELEVATIONS, SURFACES } from '#web/lib/options.ts';

import type { FoundLoop } from './auto.ts';

const TASTES: readonly Option<Taste>[] = [
  { icon: Wind, label: 'Headwind first', value: 'wind' },
  { icon: Leaf, label: 'Scenery', value: 'scenery' },
  { icon: TriangleAlert, label: 'Quiet roads', value: 'quiet' },
  { icon: Bike, label: 'Cycle paths', value: 'cycleways' },
  { icon: Waves, label: 'By the water', value: 'water' },
  { icon: TreePine, label: 'Shade', value: 'shade' },
  { icon: Gauge, label: 'No stop and go', value: 'flow' },
];

const PLACE: Readonly<Record<Direction, string>> = {
  any: 'Any direction',
  e: 'East',
  n: 'North',
  ne: 'North east',
  nw: 'North west',
  s: 'South',
  se: 'South east',
  sw: 'South west',
  w: 'West',
};

export type Preferences = {
  readonly tastes: readonly Taste[];
  readonly wishes: RideWishes;
};

type PreferencesProps = {
  readonly preferences: Preferences;
  readonly onChange: (preferences: Preferences) => void;
};

/** What roads should be like, for loops and for every leg between two points. */
const RoadWishes = ({ preferences: { tastes, wishes }, onChange }: PreferencesProps): JSX.Element => {
  const [open, setOpen] = useState(false);
  const change = (more: Partial<RideWishes>): void => {
    onChange({ tastes, wishes: { ...wishes, ...more } });
  };
  return (
    <div className="space-y-5">
      <Chips
        name="tastes"
        label="What matters to you"
        options={TASTES}
        values={tastes}
        multiple
        onChange={(next) => {
          onChange({ tastes: next, wishes: { ...wishes, quiet: next.includes('quiet') } });
        }}
      />
      <Segmented
        name="elevation"
        label="Elevation"
        options={ELEVATIONS}
        value={wishes.elevation}
        onChange={(elevation) => {
          change({ elevation });
        }}
      />
      <Segmented
        name="surface"
        label="Surface"
        options={SURFACES}
        value={wishes.surface}
        onChange={(surface) => {
          change({ surface });
        }}
      />
      <div>
        <button
          type="button"
          aria-expanded={open}
          className="press flex min-h-11 w-full items-center gap-2 text-left"
          onClick={() => {
            setOpen(!open);
          }}
        >
          <span className="flex-1 text-[0.9375rem] font-bold">Direction</span>
          <span className="text-[0.9375rem] text-muted">{PLACE[wishes.direction]}</span>
          <ChevronDown className={`size-5 text-muted ${open ? 'rotate-180' : ''}`} aria-hidden />
        </button>
        {open ? (
          <Compass
            value={wishes.direction}
            onChange={(direction) => {
              change({ direction });
            }}
          />
        ) : null}
      </div>
    </div>
  );
};

/** The two or three things about a loop that set it apart. */
const notesOf = ({ merits, outlook }: FoundLoop): string => {
  const wind =
    outlook !== null && Math.abs(outlook.homeward) >= 4
      ? [outlook.homeward > 0 ? 'headwind first' : 'headwind at the end']
      : [];
  const shares = [
    [merits.water / 2, 'by the water'],
    [merits.shade, 'woods'],
    [merits.cycleways, 'cycle paths'],
  ] as const;
  return [
    ...wind,
    ...shares
      .filter(([share]) => share >= 0.08)
      .toSorted(([a], [b]) => b - a)
      .slice(0, 2)
      .map(([share, name]) => `${formatPercent(share)} ${name}`),
  ].join(' · ');
};

const Choices = ({
  loops,
  chosen,
  onChoose,
}: {
  readonly loops: readonly FoundLoop[];
  readonly chosen: number;
  readonly onChoose: (index: number) => void;
}): JSX.Element => (
  <ul className="grid gap-2" aria-label="Loops that odo found">
    {loops.map((loop, index) => (
      <li key={loop.cost}>
        <button
          type="button"
          aria-pressed={index === chosen}
          className="press w-full rounded-[1.25rem] bg-white px-4 py-3 text-left leading-tight shadow-card hover:bg-tint/50 aria-pressed:bg-tint aria-pressed:shadow-chosen"
          onClick={() => {
            onChoose(index);
          }}
        >
          <span className="numbers flex gap-3 font-bold">
            <span className="flex-1">{index === 0 ? 'Best match' : `Another way ${index}`}</span>
            <span>{formatDistance(trackLength(loop.track))}</span>
            <span>↑ {formatMetres(ascentAndDescent(sampleElevation(loop.track)).ascent)}</span>
          </span>
          <span className="mt-1 block text-[0.875rem] text-muted">{notesOf(loop)}</span>
        </button>
      </li>
    ))}
  </ul>
);

/** Lets odo draw: a loop from the start, through every place that is already set. */
export const LoopCard = ({
  preferences,
  onChange,
  places,
  loops,
  chosen,
  busy,
  problem,
  onChoose,
  onFind,
}: PreferencesProps & {
  /** How many places besides the start the loop has to pass. */
  readonly places: number;
  readonly loops: readonly FoundLoop[];
  readonly chosen: number;
  readonly busy: boolean;
  readonly problem: Error | null;
  readonly onChoose: (index: number) => void;
  readonly onFind: (again: boolean) => void;
}): JSX.Element => {
  const { tastes, wishes } = preferences;
  const km = wishes.length.by === 'distance' ? wishes.length.km : 40;
  const via = places === 1 ? 'through your point' : `through your ${places} points`;
  return (
    <section className="space-y-5" aria-label="Loop">
      <Slider
        label="Length of a loop"
        shown={`${km} km`}
        min={10}
        max={200}
        step={5}
        value={km}
        onChange={(next) => {
          onChange({ tastes, wishes: { ...wishes, length: { by: 'distance', km: next } } });
        }}
      />
      <RoadWishes preferences={preferences} onChange={onChange} />
      {problem === null ? null : <Problem>{problem.message}</Problem>}
      <Button
        busy={busy}
        onClick={() => {
          onFind(false);
        }}
      >
        {busy ? 'Comparing loops' : `Find a loop${places === 0 ? '' : ` ${via}`}`}
      </Button>
      {loops.length === 0 ? null : (
        <>
          <Choices loops={loops} chosen={chosen} onChoose={onChoose} />
          <TextButton
            tone="primary"
            disabled={busy}
            onClick={() => {
              onFind(true);
            }}
          >
            <RefreshCw className="size-4.5" aria-hidden /> Show me others
          </TextButton>
        </>
      )}
    </section>
  );
};
