import type { Route, WindEffect } from '@odo/contract';
import { timeAt } from '@odo/engine';
import type { ElevationSample } from '@odo/engine';
import type { JSX } from 'react';

import { elevationAt, gradeAt, spanAt, windAt } from '#web/lib/along.ts';
import { formatClock, formatMark, formatMetres, formatRange } from '#web/lib/format.ts';

import { CLIMB_KEY } from './lens.ts';
import type { Lens, Topics } from './lens.ts';
import { KIND_LABEL } from './look.ts';
import type { Focus } from './use-focus.ts';

/** Less than this share of the ride does not earn a place in the key. */
const WORTH_NAMING = 0.03;

const Key = ({
  lens,
  topics,
  full,
}: {
  readonly lens: Lens;
  readonly topics: Topics;
  readonly full: boolean;
}): JSX.Element => {
  const key: readonly (readonly [string, string])[] =
    lens === 'climbs'
      ? CLIMB_KEY
      : topics[lens].entries
          .filter(({ share }) => full || share > WORTH_NAMING)
          .map(({ color, label }) => [label, color]);
  return (
    <>
      {key.map(([label, color]) => (
        <span key={label} className="flex items-center gap-1.5">
          <span
            className="size-2.5 rounded-[3px] ring-1 ring-black/10 ring-inset"
            style={{ background: color }}
          />
          {label}
        </span>
      ))}
    </>
  );
};

const windText = (effect: number): string => {
  if (Math.abs(effect) < 1) {
    return 'No wind';
  }
  return `${effect > 0 ? 'Tailwind' : 'Headwind'} ${Math.round(Math.abs(effect))} km/h`;
};

type ReadoutProps = {
  readonly route: Route;
  readonly samples: readonly ElevationSample[];
  readonly wind: readonly WindEffect[];
  readonly topics: Topics;
  readonly startTime: string;
  readonly focus: Focus;
  readonly preview: boolean;
  /** Whether there is room for everything known about a point. */
  readonly full: boolean;
};

const SIGN: Readonly<Record<number, string>> = { [-1]: '−', 1: '+' };

const AtCursor = ({
  route,
  samples,
  wind,
  topics,
  startTime,
  focus,
  preview,
  full,
  at,
}: ReadoutProps & { readonly at: number }): JSX.Element => {
  const { distance, duration } = route;
  const time = timeAt({ distance, duration, start: Date.parse(startTime) }, at);
  const surface = KIND_LABEL[spanAt(route.terrain, at) ?? 'unknown'];
  const kind = spanAt(route.roads, at);
  const road = kind === undefined ? '' : KIND_LABEL[kind];
  const grade = Math.round(gradeAt(samples, at));
  const kindOf = (lens: Lens): string => {
    const here = spanAt(topics[lens].exact, at);
    return topics[lens].entries.find((entry) => entry.kind === here)?.label ?? '';
  };
  const value: Readonly<Record<Lens, string>> = {
    climbs: `${SIGN[Math.sign(grade)] ?? ''}${Math.abs(grade)}%`,
    roads: road,
    scenery: kindOf('scenery'),
    shade: kindOf('shade'),
    surface,
    traffic: kindOf('traffic'),
    wind: windText(windAt(wind, at)),
  };
  return (
    <>
      <span className="numbers font-bold">{formatMark(at)}</span>
      <span className="numbers">{formatClock(new Date(time).toISOString())}</span>
      <span className="numbers">{formatMetres(elevationAt(samples, at))}</span>
      <span className="font-bold">{value[preview ? 'climbs' : focus.lens]}</span>
      {full ? (
        <span className="text-muted">
          {(
            [
              'surface',
              'roads',
              ...(wind.length > 0 ? ['wind' as const] : []),
              ...(topics.shade.exact.length === 0 ? [] : ['shade' as const]),
            ] as const
          )
            .filter((lens) => preview || lens !== focus.lens)
            .map((lens) => value[lens])
            .join(' · ')}
        </span>
      ) : null}
    </>
  );
};

const Resting = ({ route, topics, focus, preview, full }: ReadoutProps): JSX.Element => {
  const section = route.sections[focus.section];
  const climb = focus.climb === null ? undefined : route.climbs[focus.climb];
  if (preview && section !== undefined) {
    return (
      <>
        <span className="font-bold">{section.name}</span>
        <span className="numbers text-muted">{formatRange(section.from, section.to)}</span>
      </>
    );
  }
  if (climb !== undefined) {
    return (
      <>
        <span className="font-bold">Climb {(focus.climb ?? 0) + 1}</span>
        <span className="numbers">{formatMark(climb.to - climb.from)}</span>
        <span className="numbers">{climb.averageGrade.toFixed(1)}% average</span>
        <span className="numbers">{Math.round(climb.maxGrade)}% at most</span>
      </>
    );
  }
  if (focus.lens === 'climbs' && route.climbs.length === 0) {
    return <span className="text-muted">No climbs on this one</span>;
  }
  return <Key lens={focus.lens} topics={topics} full={full} />;
};

/** What the colours mean, or everything about the point under the finger. Always one line, so that nothing moves. */
export const Readout = (props: ReadoutProps): JSX.Element => {
  const { cursor } = props.focus;
  return (
    <div className="no-scrollbar relative fade-right flex h-5 min-w-0 flex-1 items-center gap-3 overflow-x-auto pr-6 text-[0.875rem] whitespace-nowrap">
      {cursor === null ? <Resting {...props} /> : <AtCursor {...props} at={cursor} />}
    </div>
  );
};
