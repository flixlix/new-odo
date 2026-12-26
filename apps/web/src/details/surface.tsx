import type { Route } from '@odo/contract';
import { sharesOf } from '@odo/engine';
import type { JSX } from 'react';

import { formatDistance, formatPercent } from '#web/lib/format.ts';

import { KIND_LABEL, lookOf } from './look.ts';
import type { Kind } from './look.ts';
import { Part } from './part.tsx';

type PickProps = {
  readonly picked: Kind | null;
  readonly onPick: (kind: Kind | null) => void;
};

/** How much there is of each kind. Tapping one shows where it is, on the graph and on the map. */
const Composition = ({
  title,
  text,
  spans,
  picked,
  onPick,
}: PickProps & {
  readonly title: string;
  readonly text: string;
  readonly spans: Route['roads'] | Route['terrain'];
}): JSX.Element => (
  <Part title={title} text={text}>
    <ul className="-mx-3">
      {sharesOf<Kind>(spans).map(({ kind, distance, share }) => (
        <li key={kind}>
          <button
            type="button"
            aria-pressed={picked === kind}
            className="press flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 text-left transition-colors duration-150 aria-pressed:bg-tint aria-pressed:text-primary"
            onClick={() => {
              onPick(picked === kind ? null : kind);
            }}
          >
            <span className="size-5 shrink-0 rounded-md" style={lookOf(kind)} aria-hidden />
            <span className="w-28 shrink-0">{KIND_LABEL[kind]}</span>
            <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-[#e9efec]" aria-hidden>
              <span
                className="block h-full min-w-1 rounded-full"
                style={{ backgroundColor: lookOf(kind).backgroundColor, width: `${share * 100}%` }}
              />
            </span>
            <span className="numbers w-24 shrink-0 text-right text-[14px]">
              {formatDistance(distance)} <span className="text-muted">{formatPercent(share)}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  </Part>
);

type KindsProps = PickProps & { readonly route: Route };

export const TerrainTypes = ({ route, ...pick }: KindsProps): JSX.Element => (
  <Composition title="Terrain types" text={route.texts.terrain} spans={route.terrain} {...pick} />
);

export const RoadTypes = ({ route, ...pick }: KindsProps): JSX.Element => (
  <Composition title="Road types" text={route.texts.roads} spans={route.roads} {...pick} />
);
