import type { Route } from '@odo/contract';
import { distanceBetween } from '@odo/engine';
import { CornerUpLeft, CornerUpRight, Flag, MoveUp, RefreshCw, Undo2 } from 'lucide-react';
import type { JSX } from 'react';

import { Spinner } from '#web/components/controls.tsx';
import { formatDistance } from '#web/lib/format.ts';
import { turnText } from '#web/lib/turns.ts';
import type { Tracking } from '#web/lib/use-tracking.ts';

const SYMBOL = 'size-10 shrink-0';

const turnSymbol = ({ guidance, joined }: Tracking): JSX.Element => {
  if (guidance?.offRoute === true && joined) {
    return <RefreshCw className={SYMBOL} aria-hidden />;
  }
  const kind = guidance?.next?.kind;
  if (kind === undefined || !joined) {
    return <Flag className={SYMBOL} aria-hidden />;
  }
  if (kind === 'u_turn') {
    return <Undo2 className={SYMBOL} aria-hidden />;
  }
  if (kind.endsWith('left')) {
    return <CornerUpLeft className={SYMBOL} aria-hidden />;
  }
  return kind.endsWith('right') ? (
    <CornerUpRight className={SYMBOL} aria-hidden />
  ) : (
    <MoveUp className={SYMBOL} aria-hidden />
  );
};

const instruction = (
  { fix, guidance, blocked, joined }: Tracking,
  { start }: Route,
): readonly [string, string] => {
  if (blocked) {
    return ['No location', 'Allow odo to use your location in the browser settings.'];
  }
  if (fix === null || guidance === null) {
    return ['Finding you', 'Go outside for a better signal.'];
  }
  if (guidance.arrived) {
    return ['You made it', 'That was a good one.'];
  }
  if (!joined) {
    return [formatDistance(distanceBetween(fix, start)), 'to the start of your ride'];
  }
  if (guidance.offRoute) {
    return ['You left the route', 'Head back to the line, or let odo find a new way.'];
  }
  if (guidance.next === null) {
    return [formatDistance(guidance.nextIn), 'Follow the route to the finish'];
  }
  return [formatDistance(guidance.nextIn), turnText(guidance.next.kind, guidance.next.exit)];
};

/** The one thing to know right now, large enough to read while riding. */
export const Instruction = ({
  route,
  tracking,
  searching,
}: {
  readonly route: Route;
  readonly tracking: Tracking;
  /** Whether odo looks for another way, which can take a while. */
  readonly searching: boolean;
}): JSX.Element => {
  const [title, text] = searching
    ? ['One moment', 'odo is looking for another way.']
    : instruction(tracking, route);
  return (
    <div
      className="flex items-center gap-4 rounded-3xl bg-primary px-5 py-4 text-white shadow-float"
      aria-live="polite"
    >
      {searching ? (
        <span className="grid size-10 shrink-0 place-items-center">
          <Spinner />
        </span>
      ) : (
        turnSymbol(tracking)
      )}
      <p className="min-w-0">
        <span className="numbers block text-[2rem] leading-none font-bold tracking-[-0.02em]">{title}</span>
        <span className="mt-1.5 block text-[1.0625rem] leading-tight">{text}</span>
      </p>
    </div>
  );
};
