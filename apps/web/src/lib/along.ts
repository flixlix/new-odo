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

/** The height at a point, on the straight line between the samples around it. */
export const elevationAt = (samples: readonly ElevationSample[], at: number): number => {
  const next = samples.findIndex((sample) => sample.at >= at);
  const after = samples[next === -1 ? samples.length - 1 : next];
  const before = samples[next - 1] ?? after;
  if (before === undefined || after === undefined) {
    return 0;
  }
  const length = after.at - before.at;
  return length > 0
    ? before.elevation + ((after.elevation - before.elevation) * (at - before.at)) / length
    : after.elevation;
};

/** Per cent, over the hundred metres around a point: what a rider feels rather than a single bump. */
export const gradeAt = (samples: readonly ElevationSample[], at: number): number => {
  const from = Math.max(0, at - 50);
  const to = Math.min(samples.at(-1)?.at ?? 0, at + 50);
  return to > from ? ((elevationAt(samples, to) - elevationAt(samples, from)) / (to - from)) * 100 : 0;
};

export const windAt = (effects: readonly WindEffect[], at: number): number =>
  closest(effects, at)?.effect ?? 0;

/** Kilometre marks at a round distance, at most `count` of them. */
export const ticksBetween = ({ from, to }: Stretch, count = 4): number[] => {
  const rough = (to - from) / count;
  const step =
    [100, 200, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000].find((size) => size >= rough) ?? 100_000;
  const first = Math.ceil(from / step) * step;
  return Array.from({ length: Math.floor((to - first) / step) + 1 }, (_, index) => first + index * step);
};
