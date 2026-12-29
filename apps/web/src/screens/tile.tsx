import type { LatLon, Route, RouteProfile } from '@odo/contract';
import { Link } from '@tanstack/react-router';
import { Shuffle } from 'lucide-react';
import { useState } from 'react';
import type { JSX, ReactNode } from 'react';

import { Amount } from '#web/components/amount.tsx';
import { Button } from '#web/components/controls.tsx';
import { Hills } from '#web/components/hills.tsx';
import { Searching } from '#web/components/searching.tsx';
import { DIFFICULTY_LABEL, formatDistance, formatDuration, formatMetres } from '#web/lib/format.ts';
import { useRefreshSuggestion, useSearch } from '#web/lib/queries.ts';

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
    className={`relative flex h-[11.625rem] flex-col overflow-hidden rounded-[1.75rem] bg-white shadow-float transition-[scale,outline-color] duration-200 ease-swift motion-reduce:transition-none lg:h-[11rem] lg:outline-3 lg:outline-offset-2 ${
      active ? 'lg:outline-(--ring)' : 'max-lg:scale-[0.97] lg:outline-transparent'
    }`}
    style={{ '--ring': profile.color }}
  >
    <p className="flex items-center gap-2 px-5 pt-4 pr-36 text-[0.875rem] leading-5 font-bold text-muted">
      <span className="size-2.5 shrink-0 rounded-full" style={{ background: profile.color }} aria-hidden />
      <span className="truncate">{profile.name}</span>
    </p>
    {children}
  </div>
);

const Search = ({ profile }: { readonly profile: RouteProfile }): JSX.Element => (
  <Searching wishes={profile.wishes} color={profile.color} steps={useSearch(profile.id)} />
);

const Ride = ({
  route,
  profile,
  start,
  found,
}: {
  readonly route: Route;
  readonly profile: RouteProfile;
  readonly start: LatLon | null;
  /** Whether the rider saw odo search for it. */
  readonly found: boolean;
}): JSX.Element => {
  const refresh = useRefreshSuggestion(profile.id, start);
  if (refresh.isPending) {
    return <Search profile={profile} />;
  }
  return (
    <div className={`contents ${found || refresh.isSuccess ? 'arrive' : ''}`}>
      <Link
        to="/route/$id"
        params={{ id: route.id }}
        viewTransition
        className="px-5 outline-none after:absolute after:inset-0 after:rounded-[1.75rem] focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-primary"
      >
        <h2 className="truncate pt-1 pr-8 text-[1.3125rem] leading-7 font-bold tracking-[-0.015em]">
          {route.name}
        </h2>
      </Link>
      <p className="flex items-baseline gap-4 px-5 pt-0.5 text-[1.0625rem]">
        <Amount>{formatDuration(route.duration)}</Amount>
        <Amount>{formatDistance(route.distance)}</Amount>
        <Amount>{`↑ ${formatMetres(route.ascent)}`}</Amount>
      </p>
      <p className="pointer-events-none absolute top-4 right-14 text-[0.875rem] leading-5 text-muted">
        {DIFFICULTY_LABEL[route.difficulty]}
      </p>
      {refresh.error === null ? (
        <Hills
          heights={route.sparkline}
          min={route.minElevation}
          max={route.maxElevation}
          color={profile.color}
          deep
          className="mt-auto h-24 lg:h-21"
        />
      ) : (
        <p role="alert" className="line-clamp-3 px-5 pt-2 text-[0.9375rem] text-pretty text-danger">
          {refresh.error.message}
        </p>
      )}
      <button
        type="button"
        aria-label="Suggest another ride"
        className="press absolute top-1.5 right-2 grid size-11 place-items-center rounded-full text-muted hover:bg-canvas hover:text-ink"
        onClick={() => {
          refresh.mutate();
        }}
      >
        <Shuffle className="size-5" aria-hidden />
      </button>
    </div>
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
  const [searched] = useState(suggestion?.data === undefined);
  if (suggestion?.data !== undefined) {
    return <Ride route={suggestion.data} profile={profile} start={start} found={searched} />;
  }
  if (suggestion?.error) {
    return (
      <div className="flex flex-1 flex-col justify-between px-5 pt-2 pb-4">
        <p className="line-clamp-3">{suggestion.error.message}</p>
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
    <p className="px-5 pt-2 text-lg leading-snug">Choose where you start, and odo finds a ride for you.</p>
  ) : (
    <Search profile={profile} />
  );
};
