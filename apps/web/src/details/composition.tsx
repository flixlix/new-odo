import type { JSX, ReactNode } from 'react';

import { formatDistance, formatPercent } from '#web/lib/format.ts';

import { LENS_LABEL } from './lens.ts';
import type { Entry, Lens } from './lens.ts';
import { Part } from './part.tsx';
import type { Focus } from './use-focus.ts';

/** How much there is of each kind. Tapping one shows where it is, on the graph and on the map. */
export const Composition = ({
  lens,
  text,
  entries,
  focus,
  children,
}: {
  readonly lens: Exclude<Lens, 'climbs'>;
  readonly text: string;
  readonly entries: readonly Entry[];
  readonly focus: Focus;
  readonly children?: ReactNode;
}): JSX.Element => (
  <Part title={LENS_LABEL[lens]} text={text} lens={lens}>
    <div className="mb-1 flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden>
      {entries.map(({ kind, color, share }) => (
        <span key={kind} className="min-w-0.5" style={{ background: color, width: `${share * 100}%` }} />
      ))}
    </div>
    <ul className="-mx-3">
      {entries.map(({ kind, label, color, distance, share }) => (
        <li key={kind}>
          <button
            type="button"
            aria-pressed={focus.lens === lens && focus.kind === kind}
            className="press flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 text-left aria-pressed:bg-tint"
            onClick={() => {
              focus.toggleKind(lens, kind);
            }}
          >
            <span
              className="size-4 shrink-0 rounded-[5px] ring-1 ring-black/10 ring-inset"
              style={{ background: color }}
              aria-hidden
            />
            <span className="min-w-0 flex-1">{label}</span>
            <span className="numbers text-[0.9375rem]">{formatDistance(distance)}</span>
            <span className="numbers w-11 text-right text-[0.9375rem] text-muted">
              {formatPercent(share)}
            </span>
          </button>
        </li>
      ))}
    </ul>
    {children}
  </Part>
);
