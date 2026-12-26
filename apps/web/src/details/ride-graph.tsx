import type { Climb, Route, WindEffect } from '@odo/contract';
import { sampleElevation, timeAt } from '@odo/engine';
import { colors } from '@odo/map-style';
import { useMemo } from 'react';
import type { JSX, ReactNode } from 'react';

import { DifficultyDots } from '#web/components/difficulty.tsx';
import { clip, elevationAt, gradeAt, spanAt, ticksBetween, windAt } from '#web/lib/along.ts';
import type { Stretch } from '#web/lib/along.ts';
import { formatClock, formatDistance, formatMetres } from '#web/lib/format.ts';

import { KIND_LABEL, lookOf } from './look.ts';
import type { Kind } from './look.ts';
import { Part } from './part.tsx';
import { ProfileChart } from './profile-chart.tsx';
import { scaleOf } from './scale.ts';
import { Scrubber } from './scrubber.tsx';

const signed = (value: number): string => {
  const rounded = Math.round(value);
  if (rounded === 0) {
    return '0';
  }
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)}`;
};

const windText = (effect: number): string => {
  if (Math.abs(effect) < 2) {
    return 'Hardly any';
  }
  return `${Math.abs(Math.round(effect))} ${effect > 0 ? 'tailwind' : 'headwind'}`;
};

const Fact = ({ label, value }: { readonly label: string; readonly value: string }): JSX.Element => (
  <div className="min-w-0">
    <dt className="text-[13px] text-muted">{label}</dt>
    <dd className="truncate text-[15px] font-bold">{value}</dd>
  </div>
);

type Samples = ReturnType<typeof sampleElevation>;

/** Where the line stands: how far, when, how high and how steep. */
const Here = ({
  route,
  samples,
  startTime,
  cursor,
}: {
  readonly route: Route;
  readonly samples: Samples;
  readonly startTime: string;
  readonly cursor: number;
}): JSX.Element => {
  const { distance, duration } = route;
  const time = new Date(timeAt({ distance, duration, start: Date.parse(startTime) }, cursor)).toISOString();
  return (
    <p className="numbers flex justify-between text-[15px]">
      <span>
        {(cursor / 1000).toFixed(1)} km · {formatClock(time)}
      </span>
      <span>
        {formatMetres(elevationAt(samples, cursor))} · {signed(gradeAt(samples, cursor))} %
      </span>
    </p>
  );
};

const CHIP =
  'press min-h-11 shrink-0 rounded-full border px-4 text-[15px] whitespace-nowrap transition-colors duration-150';

const chip = (active: boolean): string =>
  `${CHIP} ${active ? 'border-primary bg-tint font-bold text-primary' : 'border-line bg-white'}`;

const Climbs = ({
  climbs,
  selected,
  onSelect,
}: {
  readonly climbs: readonly Climb[];
  readonly selected: Climb | undefined;
  readonly onSelect: (climb: Climb | null) => void;
}): JSX.Element => (
  <fieldset className="min-w-0 no-scrollbar -mx-5 flex gap-2 overflow-x-auto overscroll-x-contain px-5 lg:-mx-6 lg:px-6">
    <legend className="sr-only">Zoom to a climb</legend>
    <button
      type="button"
      aria-pressed={selected === undefined}
      className={chip(selected === undefined)}
      onClick={() => {
        onSelect(null);
      }}
    >
      Whole ride
    </button>
    {climbs.map((climb, index) => (
      <button
        key={climb.from}
        type="button"
        aria-pressed={climb === selected}
        className={chip(climb === selected)}
        onClick={() => {
          onSelect(climb);
        }}
      >
        Climb {index + 1} <span className="numbers ml-1 text-[13px]">{formatMetres(climb.ascent)}</span>
      </button>
    ))}
  </fieldset>
);

const ClimbFacts = ({ climb }: { readonly climb: Climb }): JSX.Element => (
  <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-2 rounded-2xl border border-line bg-white p-4 sm:grid-cols-4">
    <div>
      <dt className="text-[13px] text-muted">Difficulty</dt>
      <dd className="mt-1">
        <DifficultyDots difficulty={climb.difficulty} />
      </dd>
    </div>
    <Fact label="Length" value={formatDistance(climb.to - climb.from)} />
    <Fact label="Average" value={`${climb.averageGrade.toFixed(1)} %`} />
    <Fact label="Steepest" value={`${climb.maxGrade.toFixed(1)} %`} />
  </dl>
);

/** One more thing about the same kilometres, and what it is where the line stands. */
const Lane = ({
  label,
  value,
  children,
}: {
  readonly label: string;
  readonly value: string | undefined;
  readonly children: ReactNode;
}): JSX.Element => (
  <div className="pt-3">
    <p className="mb-1.5 flex justify-between text-[13px] leading-none">
      <span className="text-muted">{label}</span>
      <span className="font-bold">{value}</span>
    </p>
    {children}
  </div>
);

const labelAt = (
  spans: readonly (Stretch & { readonly kind: Kind })[],
  cursor: number | null,
): string | undefined => {
  const kind = cursor === null ? undefined : spanAt(spans, cursor);
  return kind === undefined ? undefined : KIND_LABEL[kind];
};

const Kinds = ({
  spans,
  shown,
  picked,
}: {
  readonly spans: readonly (Stretch & { readonly kind: Kind })[];
  readonly shown: Stretch;
  readonly picked: Kind | null;
}): JSX.Element => (
  <div className="flex h-5 overflow-hidden rounded-md" aria-hidden>
    {clip(spans, shown).map(({ from, to, kind }) => (
      <span
        key={from}
        className="h-full transition-opacity duration-200"
        style={{
          ...lookOf(kind),
          opacity: picked === null || picked === kind ? 1 : 0.15,
          width: `${((to - from) / (shown.to - shown.from)) * 100}%`,
        }}
      />
    ))}
  </div>
);

/** Green above the line pushes, red below it holds back. */
const WindLane = ({
  effects,
  shown,
}: {
  readonly effects: readonly WindEffect[];
  readonly shown: Stretch;
}): JSX.Element => {
  const limit = Math.max(8, ...effects.map(({ effect }) => Math.abs(effect)));
  const bars = Array.from({ length: 60 }, (_, index) => {
    const at = shown.from + ((index + 0.5) / 60) * (shown.to - shown.from);
    return { at, effect: windAt(effects, at), x: (index / 60) * 100 };
  });
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="block h-9 w-full"
      role="img"
      aria-label="Tailwind and headwind along the ride"
    >
      {bars.map(({ at, effect, x }) => {
        const height = (Math.abs(effect) / limit) * 48;
        return (
          <rect
            key={at}
            x={x}
            y={effect > 0 ? 50 - height : 50}
            width="1.15"
            height={height}
            fill={effect > 0 ? colors.tailwind : colors.headwind}
          />
        );
      })}
      <line x1="0" x2="100" y1="50" y2="50" stroke="#b9c3bf" vectorEffect="non-scaling-stroke" />
    </svg>
  );
};

type RideGraphProps = {
  readonly route: Route;
  /** Empty while there is no forecast. */
  readonly wind: readonly WindEffect[];
  readonly startTime: string;
  readonly cursor: number | null;
  readonly onCursor: (at: number | null) => void;
  /** The climb zoomed in on. */
  readonly climb: Climb | undefined;
  readonly onClimb: (climb: Climb | null) => void;
  /** The surface or road pointed out. */
  readonly picked: Kind | null;
};

/** Height, surface, roads and wind over the same kilometres, so that one look shows where they meet. */
export const RideGraph = ({
  route,
  wind,
  startTime,
  cursor,
  onCursor,
  climb,
  onClimb,
  picked,
}: RideGraphProps): JSX.Element => {
  const { distance, track } = route;
  const samples = useMemo(() => sampleElevation(track), [track]);
  const shown = useMemo<Stretch>(
    () => (climb === undefined ? { from: 0, to: distance } : { from: climb.from, to: climb.to }),
    [climb, distance],
  );
  const visible = useMemo(
    () => samples.filter(({ at }) => at >= shown.from && at <= shown.to),
    [samples, shown],
  );
  const heights = visible.map(({ elevation }) => elevation);
  const scale = scaleOf(visible, shown);
  return (
    <Part title="Along the ride" text={route.texts.elevation}>
      {route.climbs.length === 0 ? null : (
        <Climbs climbs={route.climbs} selected={climb} onSelect={onClimb} />
      )}
      {climb === undefined ? null : <ClimbFacts climb={climb} />}
      <div className="mt-4 mb-2 h-5">
        {cursor === null ? (
          <p className="text-[15px] leading-5 text-muted">Drag along the graph to look closer.</p>
        ) : (
          <Here route={route} samples={samples} startTime={startTime} cursor={cursor} />
        )}
      </div>
      <Scrubber shown={shown} cursor={cursor} onCursor={onCursor}>
        <div className="relative h-36">
          <ProfileChart samples={visible} climbs={route.climbs} shown={shown} />
          <span className="numbers absolute top-0 right-0 text-[11px] text-muted">
            {formatMetres(Math.max(...heights))}
          </span>
        </div>
        <Lane label="Surface" value={labelAt(route.terrain, cursor)}>
          <Kinds spans={route.terrain} shown={shown} picked={picked} />
        </Lane>
        <Lane label="Roads" value={labelAt(route.roads, cursor)}>
          <Kinds spans={route.roads} shown={shown} picked={picked} />
        </Lane>
        {wind.length === 0 ? null : (
          <Lane label="Wind (km/h)" value={cursor === null ? undefined : windText(windAt(wind, cursor))}>
            <WindLane effects={wind} shown={shown} />
          </Lane>
        )}
      </Scrubber>
      <div className="relative mt-1.5 h-4" aria-hidden>
        {ticksBetween(shown).map((tick) => (
          <span
            key={tick}
            className="numbers absolute -translate-x-1/2 text-[11px] text-muted first:translate-x-0"
            style={{ left: `${scale.x(tick)}%` }}
          >
            {/* Marks can be 200 m apart, so they are not rounded like distances. */}
            {tick / 1000}
          </span>
        ))}
        <span className="absolute right-0 text-[11px] text-muted">km</span>
      </div>
    </Part>
  );
};
