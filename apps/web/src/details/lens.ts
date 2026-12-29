import type { Light, RideLight, Route, Steepness, WindEffect } from '@odo/contract';
import { sharesOf } from '@odo/engine';
import { colors } from '@odo/map-style';

import type { Stretch } from '#web/lib/along.ts';

import { KIND_COLOR, KIND_LABEL, STEEPNESS_COLOR } from './look.ts';
import type { Kind } from './look.ts';

/** The one topic that the map and the graph talk about at a time. */
export type Lens = 'climbs' | 'roads' | 'shade' | 'surface' | 'wind';

export type Effect = 'head' | 'side' | 'tail';

/** What a stretch can be, whichever topic it belongs to. */
export type PaintKind = Effect | Kind | Light | Steepness;

type Span = Stretch & { readonly kind: PaintKind };

export type Paint = Span & { readonly color: string };

export type Entry = {
  readonly kind: PaintKind;
  readonly label: string;
  readonly color: string;
  readonly distance: number;
  readonly share: number;
};

export type Topic = {
  /** The coloured stretches, for the route on the map and the area under the line. */
  readonly paints: readonly Paint[];
  /** The same with every speck, for a closer look. */
  readonly exact: readonly Paint[];
  /** How much there is of each kind, the most first. Climbs have none. */
  readonly entries: readonly Entry[];
};

export const LENS_LABEL: Readonly<Record<Lens, string>> = {
  climbs: 'Climbs',
  roads: 'Roads',
  shade: 'Shade',
  surface: 'Surface',
  wind: 'Wind',
};

export const CLIMB_KEY: readonly (readonly [string, string])[] = [
  ['under 4%', STEEPNESS_COLOR.light],
  ['4–7%', STEEPNESS_COLOR.medium],
  ['7–10%', STEEPNESS_COLOR.hard],
  ['over 10%', STEEPNESS_COLOR.extreme],
];

const COLOR: Readonly<Record<PaintKind, string>> = {
  ...KIND_COLOR,
  ...STEEPNESS_COLOR,
  dark: colors.lightDark,
  head: colors.headwind,
  shade: colors.lightShade,
  side: colors.windNeutral,
  sun: colors.lightSun,
  tail: colors.tailwind,
};

export const LIGHT_LABEL: Readonly<Record<Light, string>> = {
  dark: 'Sun is down',
  shade: 'In the shade',
  sun: 'In the sun',
};

const LABEL: Readonly<Record<Effect | Kind | Light, string>> = {
  ...KIND_LABEL,
  ...LIGHT_LABEL,
  head: 'Headwind',
  side: 'Little effect',
  tail: 'Tailwind',
};

/** Shorter than this share of the ride and a stretch is a speck, not information. */
const SPECK = 0.01;

/** Joins equal neighbours, and specks to whatever comes before them. For drawing only: the numbers stay exact. */
export const withoutSpecks = <Name extends PaintKind>(
  spans: readonly (Stretch & { readonly kind: Name })[],
  distance: number,
): (Stretch & { readonly kind: Name })[] => {
  const joined: (Stretch & { readonly kind: Name })[] = [];
  for (const span of spans) {
    const last = joined.at(-1);
    if (last !== undefined && (last.kind === span.kind || span.to - span.from < distance * SPECK)) {
      joined[joined.length - 1] = { ...last, to: span.to };
    } else {
      joined.push(span);
    }
  }
  return joined;
};

/** Below three kilometres an hour a rider does not notice the wind. */
export const effectOf = (effect: number): Effect => {
  if (effect >= 3) {
    return 'tail';
  }
  return effect <= -3 ? 'head' : 'side';
};

export const windSpans = (effects: readonly WindEffect[]): (Stretch & { readonly kind: Effect })[] =>
  withoutSpecks(
    effects.slice(0, -1).map(({ at, effect }, index) => ({
      from: at,
      kind: effectOf(effect),
      to: effects[index + 1]?.at ?? at,
    })),
    0,
  );

const coloured = (spans: readonly Span[]): Paint[] =>
  spans.map(({ from, kind, to }) => ({ color: COLOR[kind], from, kind, to }));

const entriesOf = (spans: readonly (Stretch & { readonly kind: Effect | Kind | Light })[]): Entry[] =>
  sharesOf(spans).map((share) => ({ ...share, color: COLOR[share.kind], label: LABEL[share.kind] }));

const composed = (
  spans: readonly (Stretch & { readonly kind: Effect | Kind })[],
  distance: number,
): Topic => ({
  entries: entriesOf(spans),
  exact: coloured(withoutSpecks(spans, 0)),
  paints: coloured(withoutSpecks(spans, distance)),
});

/** Shadows are so short that joining specks to their neighbours would lie, so the API has a calm version. */
const lightOf = (light: RideLight | null): Topic => ({
  entries: entriesOf(light?.spans ?? []),
  exact: coloured(light?.spans ?? []),
  paints: coloured(light?.overview ?? []),
});

const steepnessOf = ({ climbs }: Pick<Route, 'climbs'>): Topic => {
  const paints = coloured(
    climbs.flatMap(({ pieces }) => pieces.map(({ from, steepness, to }) => ({ from, kind: steepness, to }))),
  );
  return { entries: [], exact: paints, paints };
};

export type Topics = Readonly<Record<Lens, Topic>>;

export const topicsOf = (
  route: Pick<Route, 'climbs' | 'distance' | 'roads' | 'terrain'>,
  wind: readonly WindEffect[],
  light: RideLight | null = null,
): Topics => ({
  climbs: steepnessOf(route),
  roads: composed(route.roads, route.distance),
  shade: lightOf(light),
  surface: composed(route.terrain, route.distance),
  wind: composed(windSpans(wind), route.distance),
});
