import type { Place, RideWishes, Rider, Route } from '@odo/contract';
import { Link, useNavigate } from '@tanstack/react-router';
import { ChevronRight, Spline } from 'lucide-react';
import { useState } from 'react';
import type { JSX } from 'react';

import { Button, Problem } from '#web/components/controls.tsx';
import { Searching } from '#web/components/searching.tsx';
import { WhenField } from '#web/components/when.tsx';
import { toOffsetTime } from '#web/lib/format.ts';
import { useGenerate } from '#web/lib/queries.ts';
import { useDesk } from '#web/lib/use-media.ts';
import { startingFrom, toLocalTime } from '#web/lib/when.ts';

import { PlacePicker } from './place-picker.tsx';
import { WishesForm } from './wishes.tsx';

type CustomRideProps = {
  readonly rider: Rider;
  readonly start: Place | null;
  /** The route being edited, when this is not a new one. */
  readonly route?: Route;
};

const usualWishes = (rider: Rider): RideWishes => ({
  bike: null,
  direction: 'any',
  elevation: rider.avoid.includes('climbs') ? 'flat' : 'rolling',
  length: { by: 'duration', minutes: rider.usualMinutes },
  quiet: rider.avoid.includes('traffic'),
  stop: 'none',
  surface: rider.avoid.includes('gravel') ? 'paved' : 'mixed',
});

/** A ride made to order, or an existing one with other wishes. */
export const CustomRide = ({ rider, start, route }: CustomRideProps): JSX.Element => {
  const [wishes, setWishes] = useState(() => route?.wishes ?? usualWishes(rider));
  const [from, setFrom] = useState(start);
  const [startTime, setStartTime] = useState(() =>
    toLocalTime(new Date(route === undefined ? Date.now() : startingFrom(route.startTime))),
  );
  const generate = useGenerate();
  const navigate = useNavigate();
  const desk = useDesk();
  return (
    <form
      className="space-y-7"
      onSubmit={(event) => {
        event.preventDefault();
        if (from !== null) {
          generate.mutate(
            {
              profileId: route?.profileId ?? null,
              start: { lat: from.lat, lon: from.lon },
              startTime: toOffsetTime(new Date(startTime)),
              wishes,
            },
            {
              onSuccess: ({ id }) => {
                void navigate({ params: { id }, to: '/route/$id' });
              },
            },
          );
        }
      }}
    >
      {desk && route === undefined ? (
        <Link
          to="/draw"
          className="press card flex min-h-14 items-center gap-3.5 rounded-[1.25rem]! px-4 py-2.5 leading-tight hover:bg-tint/50"
        >
          <Spline className="size-5.5 shrink-0 text-primary" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block font-bold">Draw it yourself</span>
            <span className="mt-0.5 block text-[0.875rem] text-muted">Point by point, on a large map</span>
          </span>
          <ChevronRight className="size-5 text-muted" aria-hidden />
        </Link>
      ) : null}
      <div>
        <h3 className="mb-2.5 text-[0.9375rem] font-bold">Start</h3>
        <PlacePicker place={from} hereLabel="Current location" onPick={setFrom} />
      </div>
      <WhenField label="When" value={startTime} onChange={setStartTime} />
      <WishesForm wishes={wishes} onChange={setWishes} />
      {/* Stays in reach however far the wishes have been scrolled. */}
      <div className="sticky -bottom-5 z-10 -mx-5 space-y-3 bg-linear-to-t from-canvas from-75% to-transparent px-5 pt-8 pb-5">
        {generate.isPending ? (
          <div className="card flex">
            <Searching wishes={wishes} color="#088559" />
          </div>
        ) : null}
        {generate.error === null ? null : <Problem>{generate.error.message}</Problem>}
        <Button type="submit" busy={generate.isPending} disabled={from === null}>
          {generate.isPending ? 'Looking for good roads' : 'Find my ride'}
        </Button>
      </div>
    </form>
  );
};
