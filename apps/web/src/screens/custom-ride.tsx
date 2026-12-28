import type { Place, RideWishes, Rider, Route } from '@odo/contract';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import type { JSX } from 'react';

import { Button, Field, Problem } from '#web/components/controls.tsx';
import { Searching } from '#web/components/searching.tsx';
import { toInputTime, toOffsetTime } from '#web/lib/format.ts';
import { useGenerate } from '#web/lib/queries.ts';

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
  const [startTime, setStartTime] = useState(() => toInputTime(route?.startTime ?? new Date().toISOString()));
  const generate = useGenerate();
  const navigate = useNavigate();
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
      <div>
        <h3 className="mb-2.5 text-[0.9375rem] font-bold">Start</h3>
        <PlacePicker place={from} hereLabel="Current location" onPick={setFrom} />
      </div>
      <Field
        label="When"
        type="datetime-local"
        required
        value={startTime}
        onChange={(event) => {
          setStartTime(event.currentTarget.value);
        }}
      />
      <WishesForm wishes={wishes} onChange={setWishes} />
      {/* Stays in reach however far the wishes have been scrolled. */}
      <div className="sticky -bottom-5 z-10 -mx-5 space-y-3 bg-linear-to-t from-canvas from-75% to-transparent px-5 pt-8 pb-5">
        {generate.isPending ? (
          <div className="card flex">
            <Searching wishes={wishes} color="#088559" />
          </div>
        ) : null}
        {generate.error === null ? null : <Problem>{generate.error.message}</Problem>}
        <Button type="submit" busy={generate.isPending} disabled={from === null || startTime === ''}>
          {generate.isPending ? 'Looking for good roads' : 'Find my ride'}
        </Button>
      </div>
    </form>
  );
};
