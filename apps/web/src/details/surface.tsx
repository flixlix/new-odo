import type { RoadType, Route, Terrain } from '@odo/contract';
import { sharesOf } from '@odo/engine';
import { colors } from '@odo/map-style';
import { useId, useState } from 'react';
import type { CSSProperties, JSX } from 'react';

import { Segmented } from '#web/components/controls.tsx';
import { ROAD_LABEL, TERRAIN_LABEL, formatDistance, formatPercent } from '#web/lib/format.ts';

import { Part } from './part.tsx';

type Kind = RoadType | Terrain;

const LOOK: Readonly<Record<Kind, CSSProperties>> = {
  asphalt: { backgroundColor: colors.terrainAsphalt },
  backroad: { backgroundColor: colors.roadBackroad },
  cobblestones: {
    backgroundColor: colors.terrainCobblestones,
    backgroundImage:
      'linear-gradient(#ffffff55 1.5px, transparent 1.5px), linear-gradient(90deg, #ffffff55 1.5px, transparent 1.5px)',
    backgroundSize: '9px 7px',
  },
  country_road: { backgroundColor: colors.roadCountry },
  cycleway: { backgroundColor: colors.roadCycleway },
  dirt: {
    backgroundColor: colors.terrainDirt,
    backgroundImage: 'radial-gradient(#ffffff33 1px, transparent 1.4px)',
    backgroundSize: '7px 7px',
  },
  gravel: {
    backgroundColor: colors.terrainGravel,
    backgroundImage:
      'radial-gradient(#ffffff66 1.2px, transparent 1.6px), radial-gradient(#00000026 1px, transparent 1.4px)',
    backgroundPosition: '0 0, 4px 3px',
    backgroundSize: '8px 7px',
  },
  path: { backgroundColor: colors.roadPath },
  street: { backgroundColor: colors.roadStreet },
  unknown: { backgroundColor: colors.terrainUnknown },
};

const LABEL: Readonly<Record<Kind, string>> = { ...ROAD_LABEL, ...TERRAIN_LABEL };

type Span = { readonly from: number; readonly to: number; readonly kind: Kind };

const VIEWS = [
  { label: 'Percentage', value: 'percentage' },
  { label: 'Location', value: 'location' },
] as const;

/** What the route is made of: how much of it, or where along the way. */
const Composition = ({
  title,
  text,
  spans,
  distance,
}: {
  readonly title: string;
  readonly text: string;
  readonly spans: readonly Span[];
  readonly distance: number;
}): JSX.Element => {
  const [view, setView] = useState<'location' | 'percentage'>('percentage');
  const name = useId();
  const shares = sharesOf(spans);
  const bars =
    view === 'percentage'
      ? shares.map(({ kind, share }) => ({ key: kind, kind, share }))
      : spans.map(({ kind, from, to }) => ({ key: String(from), kind, share: (to - from) / distance }));
  return (
    <Part title={title} text={text}>
      <Segmented
        name={name}
        label={`Show ${title.toLowerCase()} by`}
        options={VIEWS}
        value={view}
        onChange={setView}
      />
      <div
        className={`mt-4 flex h-12 overflow-hidden rounded-xl ${view === 'percentage' ? 'gap-0.5' : ''}`}
        aria-hidden
      >
        {bars.map(({ key, kind, share }) => (
          <span key={key} className="h-full" style={{ ...LOOK[kind], width: `${share * 100}%` }} />
        ))}
      </div>
      {view === 'location' ? (
        <div className="numbers mt-1.5 flex justify-between text-[11px] text-muted" aria-hidden>
          <span>0 km</span>
          <span>{formatDistance(distance)}</span>
        </div>
      ) : null}
      <ul className="mt-4 space-y-2.5">
        {shares.map(({ kind, distance: length, share }) => (
          <li key={kind} className="flex items-center gap-3">
            <span className="size-5 rounded-md" style={LOOK[kind]} aria-hidden />
            <span>{LABEL[kind]}:</span>
            <span className="numbers text-[15px]">
              {formatDistance(length)} – {formatPercent(share)}
            </span>
          </li>
        ))}
      </ul>
    </Part>
  );
};

export const TerrainTypes = ({ route }: { readonly route: Route }): JSX.Element => (
  <Composition
    title="Terrain types"
    text={route.texts.terrain}
    spans={route.terrain}
    distance={route.distance}
  />
);

export const RoadTypes = ({ route }: { readonly route: Route }): JSX.Element => (
  <Composition title="Road types" text={route.texts.roads} spans={route.roads} distance={route.distance} />
);
