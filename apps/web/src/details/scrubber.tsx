import type { JSX, PointerEvent, ReactNode } from 'react';

import type { Stretch } from '#web/lib/along.ts';
import { formatDistance } from '#web/lib/format.ts';

/** Everything inside shares one distance axis. A finger or the arrow keys move along it. */
export const Scrubber = ({
  shown,
  cursor,
  onCursor,
  className = '',
  children,
}: {
  readonly shown: Stretch;
  readonly cursor: number | null;
  readonly onCursor: (at: number) => void;
  readonly className?: string;
  readonly children: ReactNode;
}): JSX.Element => {
  const { from, to } = shown;
  const length = to - from;
  const point = (event: PointerEvent<HTMLDivElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
    onCursor(from + share * length);
  };
  return (
    <div
      className={`relative cursor-crosshair touch-pan-y rounded-sm outline-offset-4 outline-primary select-none has-focus-visible:outline-2 ${className}`}
      onPointerDown={point}
      onPointerMove={point}
    >
      <input
        type="range"
        className="sr-only"
        aria-label="Position along the ride"
        aria-valuetext={formatDistance(cursor ?? from)}
        min={from}
        max={to}
        step={length / 100}
        value={cursor ?? from}
        onChange={(event) => {
          onCursor(event.currentTarget.valueAsNumber);
        }}
      />
      {children}
      {cursor === null || cursor < from || cursor > to ? null : (
        <span
          className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-primary"
          style={{ left: `${((cursor - from) / length) * 100}%` }}
        />
      )}
    </div>
  );
};
