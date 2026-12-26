import type { JSX, PointerEvent, ReactNode } from 'react';

import type { Stretch } from '#web/lib/along.ts';
import { formatMark } from '#web/lib/format.ts';

/** Everything inside shares one distance axis. A mouse, a finger or the arrow keys move along it. */
export const Scrubber = ({
  shown,
  cursor,
  playing,
  onCursor,
  onTouch,
  className = '',
  children,
}: {
  readonly shown: Stretch;
  readonly cursor: number | null;
  /** While the dot moves by itself, only a press takes over, not a mouse that passes by. */
  readonly playing: boolean;
  readonly onCursor: (at: number | null) => void;
  /** Someone takes over, so nothing should move by itself any more. */
  readonly onTouch: () => void;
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
  const leave = (event: PointerEvent<HTMLDivElement>): void => {
    if (!playing && (event.type !== 'pointerup' || event.pointerType !== 'mouse')) {
      onCursor(null);
    }
  };
  return (
    <div
      className={`relative cursor-crosshair touch-pan-y rounded-sm outline-offset-4 outline-primary select-none has-focus-visible:outline-2 ${className}`}
      onPointerDown={(event) => {
        onTouch();
        point(event);
      }}
      onPointerMove={(event) => {
        if (!playing) {
          point(event);
        }
      }}
      onPointerUp={leave}
      onPointerCancel={leave}
      onPointerLeave={leave}
    >
      <input
        type="range"
        className="sr-only"
        aria-label="Position along the ride"
        aria-valuetext={formatMark(cursor ?? from)}
        min={from}
        max={to}
        step={length / 100}
        value={cursor ?? from}
        onChange={(event) => {
          onTouch();
          onCursor(event.currentTarget.valueAsNumber);
        }}
      />
      {children}
    </div>
  );
};
