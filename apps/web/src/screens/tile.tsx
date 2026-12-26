import type { LatLon, Route, RouteProfile } from '@odo/contract';
import { Link } from '@tanstack/react-router';
import { Shuffle } from 'lucide-react';
import type { JSX, ReactNode } from 'react';

import { Button } from '#web/components/controls.tsx';
import { DifficultyDots } from '#web/components/difficulty.tsx';
import { Sparkline } from '#web/components/sparkline.tsx';
import { formatDistance, formatDuration, formatMetres } from '#web/lib/format.ts';
import { useRefreshSuggestion } from '#web/lib/queries.ts';

export const Frame = ({
  profile,
  active,
  children,
}: {
  readonly profile: RouteProfile;
  readonly active: boolean;
  readonly children: ReactNode;
}): JSX.Element => (
  <div
    className={`rounded-[28px] border border-black/10 p-1.5 shadow-float transition-[scale,opacity] duration-200 ease-swift ${
      active ? '' : 'max-lg:scale-[0.97]'
    }`}
    style={{ background: profile.color }}
  >
    <div className="relative rounded-[22px] bg-white p-4">{children}</div>
    <p className="truncate px-3 pt-2 pb-1.5 text-center text-[15px] font-bold text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.28)]">
      {profile.name}
    </p>
  </div>
);

const Waiting = (): JSX.Element => (
  <div className="animate-pulse space-y-3" aria-label="Looking for a ride">
    <div className="h-6 w-3/5 rounded-full bg-[#e9efec]" />
    <div className="h-4 w-4/5 rounded-full bg-[#e9efec]" />
    <div className="h-16 rounded-xl bg-[#e9efec]" />
  </div>
);

const Ride = ({
  route,
  color,
  start,
  profileId,
}: {
  readonly route: Route;
  readonly color: string;
  readonly start: LatLon | null;
  readonly profileId: string;
}): JSX.Element => {
  const refresh = useRefreshSuggestion(profileId, start);
  return (
    <>
      <Link
        to="/route/$id"
        params={{ id: route.id }}
        className="block rounded-xl after:absolute after:inset-0 after:rounded-[22px]"
      >
        <h2 className="truncate pr-10 text-xl leading-tight font-bold">{route.name}</h2>
      </Link>
      <p className="numbers mt-1 text-[14px]">
        {formatDuration(route.duration)} · {formatDistance(route.distance)} · {formatMetres(route.ascent)}
      </p>
      <div className="mt-2 mb-3">
        <DifficultyDots difficulty={route.difficulty} />
      </div>
      <Sparkline heights={route.sparkline} min={route.minElevation} max={route.maxElevation} color={color} />
      <button
        type="button"
        aria-label="Suggest another ride"
        className="press absolute top-2 right-2 grid size-11 place-items-center rounded-full text-muted"
        disabled={refresh.isPending}
        onClick={() => {
          refresh.mutate();
        }}
      >
        <Shuffle className={`size-5 ${refresh.isPending ? 'animate-pulse' : ''}`} aria-hidden />
      </button>
    </>
  );
};

type Suggestion = {
  readonly data: Route | undefined;
  readonly error: Error | null;
  readonly refetch: () => unknown;
};

export const TileBody = ({
  suggestion,
  profile,
  start,
}: {
  readonly suggestion: Suggestion | undefined;
  readonly profile: RouteProfile;
  readonly start: LatLon | null;
}): JSX.Element => {
  if (suggestion?.data !== undefined) {
    return <Ride route={suggestion.data} color={profile.color} start={start} profileId={profile.id} />;
  }
  if (suggestion?.error) {
    return (
      <div className="flex min-h-34 flex-col justify-between gap-3">
        <p className="text-[15px]">{suggestion.error.message}</p>
        <Button
          tone="quiet"
          className="h-11!"
          onClick={() => {
            suggestion.refetch();
          }}
        >
          Try again
        </Button>
      </div>
    );
  }
  return start === null ? (
    <p className="min-h-34 text-[15px]">Choose where you start, and odo finds a ride for you.</p>
  ) : (
    <Waiting />
  );
};
