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
    <div className="mb-1.5 flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
      {entries.map(({ kind, color, share }) => (
        <span key={kind} className="min-w-0.5" style={{ background: color, width: `${share * 100}%` }} />
      ))}
    </div>
    <ul className="-mx-3 grid grid-cols-2 gap-1">
      {entries.map(({ kind, label, color, distance, share }) => (
        <li key={kind}>
          <button
            type="button"
            aria-pressed={focus.lens === lens && focus.kind === kind}
            className="press grid min-h-12 w-full grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 rounded-2xl px-3 py-1.5 text-left hover:bg-canvas aria-pressed:bg-tint"
            onClick={() => {
              focus.toggleKind(lens, kind);
            }}
          >
            <span
              className="mt-1 size-3 shrink-0 rounded-[4px] ring-1 ring-black/10 ring-inset"
              style={{ background: color }}
              aria-hidden
            />
            <span className="truncate leading-5">{label}</span>
            <span className="numbers col-start-2 text-[0.875rem] leading-4.5 text-muted">
              <b className="text-ink">{formatPercent(share)}</b> · {formatDistance(distance)}
            </span>
          </button>
        </li>
      ))}
    </ul>
    {children}
  </Part>
);
