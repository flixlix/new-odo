import type { LatLon, RideWishes, Rider, Route } from '@odo/contract';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import type { JSX } from 'react';

import { Button, Field, Problem } from '#web/components/controls.tsx';
import { Searching } from '#web/components/searching.tsx';
import { toInputTime, toOffsetTime } from '#web/lib/format.ts';
import { useGenerate } from '#web/lib/queries.ts';

import { PlaceSearch } from './place-search.tsx';
import { WishesForm } from './wishes.tsx';

type CustomRideProps = {
  readonly rider: Rider;
  readonly start: LatLon | null;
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
  const [from, setFrom] = useState<{ readonly place: LatLon; readonly label: string } | null>(
    start === null ? null : { label: 'the start you chose', place: start },
  );
  const [startTime, setStartTime] = useState(() => toInputTime(route?.startTime ?? new Date().toISOString()));
  const generate = useGenerate();
  const navigate = useNavigate();
  return (
    <form
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (from !== null) {
          generate.mutate(
            {
              profileId: route?.profileId ?? null,
              start: { lat: from.place.lat, lon: from.place.lon },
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
      <WishesForm wishes={wishes} onChange={setWishes} />
      <Field
        label="When?"
        type="datetime-local"
        required
        value={startTime}
        onChange={(event) => {
          setStartTime(event.currentTarget.value);
        }}
      />
      <PlaceSearch
        near={from?.place ?? null}
        label={from === null ? 'Where do you start?' : `Starts at ${from.label}. Change it:`}
        onPick={(place) => {
          setFrom({ label: place.label, place });
        }}
      />
      {generate.isPending ? <Searching wishes={wishes} color="#088559" /> : null}
      {generate.error === null ? null : <Problem>{generate.error.message}</Problem>}
      <Button type="submit" busy={generate.isPending} disabled={from === null || startTime === ''}>
        {generate.isPending ? 'Looking for good roads' : 'Find my ride'}
      </Button>
    </form>
  );
};
