import { Rider } from '@odo/contract';
import type { RiderUpdate } from '@odo/contract';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { ChevronRight, LogOut, MapPin, Plus } from 'lucide-react';
import { useState } from 'react';
import type { JSX } from 'react';

import { Button, Choices, Field, Problem, Slider } from '#web/components/controls.tsx';
import { DifficultyDots } from '#web/components/difficulty.tsx';
import { Sheet } from '#web/components/sheet.tsx';
import { deleteAccount, request, signOut } from '#web/lib/api.ts';
import { formatDistance, formatDuration, formatMetres } from '#web/lib/format.ts';
import { AVOIDANCES, BIKES, LEVELS, PRIORITIES } from '#web/lib/options.ts';
import { profilesQuery, riderQuery, savedQuery } from '#web/lib/queries.ts';

import { Page } from './page.tsx';
import { PlaceSearch } from './place-search.tsx';
import { SpeedSlider } from './speed.tsx';

const useUpdateRider = (): UseMutationResult<Rider, Error, RiderUpdate> => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (update) => request('PATCH', '/rider', Rider, update),
    onSuccess: async (rider) => {
      client.setQueryData(riderQuery.queryKey, rider);
      await client.invalidateQueries({ queryKey: ['suggestion'] });
    },
  });
};

const Saved = (): JSX.Element => {
  const { data: routes, error } = useQuery(savedQuery);
  if (routes === undefined || routes.length === 0) {
    return (
      <p className="rounded-3xl border border-dashed border-[#c5d2cc] px-5 py-6 text-muted">
        {error?.message ?? 'Rides you bookmark show up here.'}
      </p>
    );
  }
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-white">
      {routes.map((route) => (
        <li key={route.id}>
          <Link
            to="/route/$id"
            params={{ id: route.id }}
            className="flex items-center gap-4 px-4 py-3.5 active:bg-tint"
          >
            <span
              className="h-11 w-1.5 shrink-0 rounded-full"
              style={{ background: route.color }}
              aria-hidden
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold">{route.name}</span>
              <span className="numbers mt-0.5 block text-[13px] text-muted">
                {formatDuration(route.duration)} · {formatDistance(route.distance)} ·{' '}
                {formatMetres(route.ascent)}
              </span>
            </span>
            {route.ridden ? (
              <span className="text-sm text-primary">Ridden</span>
            ) : (
              <DifficultyDots difficulty={route.difficulty} />
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
};

const Profiles = (): JSX.Element => {
  const { data: profiles = [] } = useQuery(profilesQuery);
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-white">
      {profiles.map((profile) => (
        <li key={profile.id}>
          <Link
            to="/profile/$id"
            params={{ id: profile.id }}
            className="flex min-h-14 items-center gap-4 px-4 active:bg-tint"
          >
            <span
              className="size-6 shrink-0 rounded-full"
              style={{ background: profile.color }}
              aria-hidden
            />
            <span className="min-w-0 flex-1 truncate font-bold">{profile.name}</span>
            <ChevronRight className="size-5 text-muted" aria-hidden />
          </Link>
        </li>
      ))}
      <li>
        <Link
          to="/profile/$id"
          params={{ id: 'new' }}
          className="flex min-h-14 items-center gap-4 px-4 text-primary active:bg-tint"
        >
          <Plus className="size-6" aria-hidden /> Add a profile
        </Link>
      </li>
    </ul>
  );
};

const RiderSettings = ({ rider }: { readonly rider: Rider }): JSX.Element => {
  const update = useUpdateRider();
  const [minutes, setMinutes] = useState(rider.usualMinutes);
  const [averageSpeed, setAverageSpeed] = useState(rider.averageSpeed);
  return (
    <div className="space-y-7">
      <div>
        <p className="mb-3 flex items-center gap-3 rounded-2xl bg-tint px-4 py-3">
          <MapPin className="size-5 shrink-0 text-primary" aria-hidden />
          <span className="min-w-0 truncate">{rider.home?.label ?? 'No usual start yet'}</span>
        </p>
        <PlaceSearch
          near={rider.home}
          label="Change where you usually start"
          onPick={(home) => {
            update.mutate({ home });
          }}
        />
      </div>
      <Choices
        name="level"
        label="Rider type"
        columns="grid-cols-1 sm:grid-cols-2"
        options={LEVELS}
        values={[rider.level]}
        onChange={([level]) => {
          update.mutate({ level: level ?? rider.level });
        }}
      />
      <Choices
        name="bike"
        label="Bike"
        columns="grid-cols-3"
        options={BIKES}
        values={[rider.bike]}
        onChange={([bike]) => {
          update.mutate({ bike: bike ?? rider.bike });
        }}
      />
      <Choices
        name="priorities"
        label="Looking for"
        multiple
        options={PRIORITIES}
        values={rider.priorities}
        onChange={(priorities) => {
          update.mutate({ priorities });
        }}
      />
      <Choices
        name="avoid"
        label="Avoiding"
        multiple
        options={AVOIDANCES}
        values={rider.avoid}
        onChange={(avoid) => {
          update.mutate({ avoid });
        }}
      />
      <Slider
        label="A usual ride"
        shown={formatDuration(minutes * 60)}
        min={30}
        max={360}
        step={15}
        value={minutes}
        onChange={(usualMinutes) => {
          setMinutes(usualMinutes);
          update.mutate({ usualMinutes });
        }}
      />
      <SpeedSlider
        rider={{ ...rider, averageSpeed }}
        onChange={(speed) => {
          setAverageSpeed(speed);
          update.mutate({ averageSpeed: speed });
        }}
      />
      {update.error === null ? null : <Problem>{update.error.message}</Problem>}
    </div>
  );
};

const Account = ({ email }: { readonly email: string }): JSX.Element => {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState('');
  const leave = async (): Promise<void> => {
    client.clear();
    await navigate({ to: '/welcome' });
  };
  const out = useMutation({ mutationFn: signOut, onSuccess: leave });
  const remove = useMutation({ mutationFn: async () => deleteAccount(password), onSuccess: leave });
  return (
    <div className="space-y-3">
      <p className="truncate text-muted">{email}</p>
      <Button
        tone="quiet"
        busy={out.isPending}
        onClick={() => {
          out.mutate();
        }}
      >
        <LogOut className="size-5" aria-hidden /> Sign out
      </Button>
      <button
        type="button"
        className="mx-auto block min-h-11 px-4 text-danger"
        onClick={() => {
          setDeleting(true);
        }}
      >
        Delete account
      </button>
      <Sheet
        title="Delete your account?"
        open={deleting}
        onClose={() => {
          setDeleting(false);
        }}
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            remove.mutate();
          }}
        >
          <p>Your profiles, routes, photos and everything odo learned about you are deleted for good.</p>
          <Field
            label="Your password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => {
              setPassword(event.currentTarget.value);
            }}
          />
          {remove.error === null ? null : <Problem>{remove.error.message}</Problem>}
          <Button type="submit" tone="danger" busy={remove.isPending}>
            Delete account
          </Button>
        </form>
      </Sheet>
    </div>
  );
};

/** What odo has picked up from the rides so far, in words. */
const learned = ({ calibration }: Rider): string => {
  if (calibration.rides === 0) {
    return 'Tell odo how a ride was, and the next ones fit better.';
  }
  const faster = Math.round((calibration.speed - 1) * 100);
  const pace =
    Math.abs(faster) < 2
      ? 'about as fast as expected'
      : `${Math.abs(faster)} % ${faster > 0 ? 'faster' : 'slower'} than expected`;
  return `From ${calibration.rides} ${calibration.rides === 1 ? 'ride' : 'rides'}: you are ${pace}.`;
};

export const You = (): JSX.Element => {
  const { data: rider } = useQuery(riderQuery);
  return (
    <Page title={rider === undefined ? 'You' : `Hi ${rider.name.split(' ')[0] ?? ''}`}>
      {rider === undefined ? null : <p className="mb-6 text-muted">{learned(rider)}</p>}
      <div className="space-y-10 [&>section>h2]:mb-3 [&>section>h2]:text-xl [&>section>h2]:font-bold">
        <section>
          <h2>Your rides</h2>
          <Saved />
        </section>
        <section>
          <h2>Route profiles</h2>
          <Profiles />
        </section>
        {rider === undefined ? null : (
          <>
            <section>
              <h2>How you ride</h2>
              <RiderSettings rider={rider} />
            </section>
            <section>
              <h2>Account</h2>
              <Account email={rider.email} />
            </section>
          </>
        )}
      </div>
    </Page>
  );
};
