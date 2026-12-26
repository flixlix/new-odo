import type { WindEffect } from '@odo/contract';
import type { ElevationSample } from '@odo/engine';

/** A part of a route, in metres from its start. */
export type Stretch = { readonly from: number; readonly to: number };

type Span<Kind extends string> = Stretch & { readonly kind: Kind };

export const spanAt = <Kind extends string>(spans: readonly Span<Kind>[], at: number): Kind | undefined =>
  (spans.find(({ to }) => at < to) ?? spans.at(-1))?.kind;

/** The parts of the spans that lie within a stretch. */
export const clip = <Kind extends string>(
  spans: readonly Span<Kind>[],
  { from, to }: Stretch,
): Span<Kind>[] =>
  spans
    .filter((span) => span.to > from && span.from < to)
    .map((span) => ({ from: Math.max(span.from, from), kind: span.kind, to: Math.min(span.to, to) }));

const closest = <Item extends { readonly at: number }>(
  items: readonly Item[],
  at: number,
): Item | undefined => {
  const next = items.findIndex((item) => item.at >= at);
  const after = items[next === -1 ? items.length - 1 : next];
  const before = items[next - 1];
  return before !== undefined && after !== undefined && at - before.at < after.at - at ? before : after;
};

export const elevationAt = (samples: readonly ElevationSample[], at: number): number =>
  closest(samples, at)?.elevation ?? 0;

/** Per cent, over the hundred metres around a point: what a rider feels rather than a single bump. */
export const gradeAt = (samples: readonly ElevationSample[], at: number): number => {
  const before = closest(samples, at - 50);
  const after = closest(samples, at + 50);
  if (before === undefined || after === undefined || after.at === before.at) {
    return 0;
  }
  return ((after.elevation - before.elevation) / (after.at - before.at)) * 100;
};

export const windAt = (effects: readonly WindEffect[], at: number): number =>
  closest(effects, at)?.effect ?? 0;

/** Kilometre marks at a round distance, about four of them. */
export const ticksBetween = ({ from, to }: Stretch): number[] => {
  const rough = (to - from) / 4;
  const step =
    [100, 200, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000].find((size) => size >= rough) ?? 100_000;
  const first = Math.ceil(from / step) * step;
  return Array.from({ length: Math.floor((to - first) / step) + 1 }, (_, index) => first + index * step);
};
