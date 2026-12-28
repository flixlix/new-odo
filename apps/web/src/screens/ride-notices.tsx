import { Conditions } from '@odo/contract';
import type { Route } from '@odo/contract';
import { useQuery } from '@tanstack/react-query';
import { CloudRain, Heart, RefreshCw, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useEffectEvent } from 'react';
import type { JSX } from 'react';

import { request } from '#web/lib/api.ts';
import { toOffsetTime } from '#web/lib/format.ts';
import type { Tracking } from '#web/lib/use-tracking.ts';

import type { Reroute } from './ride-help.tsx';

/** Rain in the next hour of riding that the rider may not be expecting. */
const useRainAhead = (route: Route): boolean => {
  const { data = false } = useQuery({
    queryFn: async () => {
      const startTime = toOffsetTime(new Date());
      const path = `/routes/${route.id}/conditions?${new URLSearchParams({ startTime }).toString()}`;
      const { forecast } = await request('GET', path, Conditions);
      const soon = Date.now() + 75 * 60_000;
      return (forecast?.tiles ?? []).some(
        (tile) =>
          tile.type === 'hour' &&
          Date.parse(tile.time) < soon &&
          (tile.rainChance >= 60 || ['rain', 'thunderstorm'].includes(tile.sky)),
      );
    },
    queryKey: ['rain-ahead', route.id],
    refetchInterval: 10 * 60_000,
  });
  return data;
};

const Banner = ({
  text,
  action,
  busy = false,
  icon: Icon,
  onAction,
  onDismiss,
}: {
  readonly text: string;
  /** Without one, this is only news. */
  readonly action?: string;
  readonly busy?: boolean;
  readonly icon: LucideIcon;
  readonly onAction?: () => void;
  readonly onDismiss: (() => void) | null;
}): JSX.Element => (
  <div
    role="alert"
    className="flex min-h-16 animate-in fade-in slide-in-from-top-2 motion-reduce:slide-in-from-top-0 items-center gap-3 rounded-3xl bg-white py-2.5 pr-2.5 pl-4 shadow-float"
  >
    <Icon className="size-6 shrink-0 text-primary" aria-hidden />
    <p className="min-w-0 flex-1 leading-tight">{text}</p>
    {action === undefined ? null : (
      <button
        type="button"
        className="press h-11 rounded-full bg-primary px-4 font-bold text-white disabled:opacity-60"
        disabled={busy}
        onClick={onAction}
      >
        {action}
      </button>
    )}
    {onDismiss === null ? null : (
      <button
        type="button"
        aria-label="Dismiss"
        className="press grid size-11 place-items-center rounded-full"
        onClick={onDismiss}
      >
        <X className="size-5" aria-hidden />
      </button>
    )}
  </div>
);

const THANKS_TIME = 5000;

const Thanks = ({ onDone }: { readonly onDone: () => void }): JSX.Element => {
  const done = useEffectEvent(onDone);
  useEffect(() => {
    const timer = setTimeout(() => {
      done();
    }, THANKS_TIME);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  return <Banner icon={Heart} text="Thank you. odo warns the next riders." onDismiss={onDone} />;
};

/** What comes up on the way, below the next turn. */
export const Notices = ({
  route,
  tracking: { guidance, joined },
  underWay,
  busy,
  rainKnown,
  thankful,
  onRainKnown,
  onThanked,
  onReroute,
}: {
  readonly route: Route;
  readonly tracking: Tracking;
  /** Whether home is far enough away for a new way there. */
  readonly underWay: boolean;
  readonly busy: boolean;
  /** Whether the rider has seen the news about rain, or is on the way home anyway. */
  readonly rainKnown: boolean;
  readonly onRainKnown: () => void;
  /** Whether the rider has just reported something. */
  readonly thankful: boolean;
  readonly onThanked: () => void;
  readonly onReroute: Reroute;
}): JSX.Element => {
  const rain = useRainAhead(route);
  const lost = guidance?.offRoute === true;
  return (
    <>
      {lost ? (
        <Banner
          icon={RefreshCw}
          text={joined ? 'Find a way back to your ride?' : 'Find a way to your ride?'}
          action="Reroute"
          busy={busy}
          onDismiss={null}
          onAction={() => {
            onReroute('off_route');
          }}
        />
      ) : null}
      {rain && !rainKnown && !lost ? (
        <Banner
          icon={CloudRain}
          text="Rain within the hour."
          {...(underWay ? { action: 'Head home' } : {})}
          busy={busy}
          onDismiss={onRainKnown}
          onAction={() => {
            onReroute('rain');
          }}
        />
      ) : null}
      {thankful ? <Thanks onDone={onThanked} /> : null}
    </>
  );
};
