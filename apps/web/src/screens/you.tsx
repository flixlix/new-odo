import { Rider } from '@odo/contract';
import type { RideWishes, RiderUpdate } from '@odo/contract';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { ChevronRight, CircleCheck, LogOut, Plus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { JSX } from 'react';

import { Button, Chips, Field, Problem, Slider, TextButton } from '#web/components/controls.tsx';
import { Hills } from '#web/components/hills.tsx';
import { Sheet } from '#web/components/sheet.tsx';
import { deleteAccount, request, signOut } from '#web/lib/api.ts';
import { textIn } from '#web/lib/form.ts';
import { formatDistance, formatDuration, formatMetres } from '#web/lib/format.ts';
import { forgetVisit } from '#web/lib/known.ts';
import { AVOIDANCES, BIKES, ELEVATION_LABEL, LEVELS, PRIORITIES, STOP_LABEL } from '#web/lib/options.ts';
import { profilesQuery, riderQuery, savedQuery } from '#web/lib/queries.ts';

import { ComputerSettings } from './computer.tsx';
import { Page } from './page.tsx';
import { PlacePicker } from './place-picker.tsx';
import { SpeedSlider } from './speed.tsx';

const useUpdateRider = (): UseMutationResult<Rider, Error, RiderUpdate> => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (update) => request('PATCH', '/rider', Rider, update),
    // One after the other, so that the last change is also the one that stays.
    scope: { id: 'rider' },
    onSuccess: async (rider) => {
      client.setQueryData(riderQuery.queryKey, rider);
      await client.invalidateQueries({ queryKey: ['suggestion'] });
    },
  });
};

/** Milliseconds without another change after which the settings are saved. */
const PAUSE = 500;

type Change = { [Key in keyof RiderUpdate]?: Exclude<RiderUpdate[Key], undefined> };

type Settings = {
  readonly draft: Rider;
  readonly error: Error | null;
  readonly change: (update: Change) => void;
};

/** Shows a change at once and saves it after a pause, as every one of them can lead to other rides. */
const useSettings = (rider: Rider): Settings => {
  const [draft, setDraft] = useState(rider);
  const { mutate, error } = useUpdateRider();
  const unsaved = useRef<Change | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const save = useCallback((): void => {
    clearTimeout(timer.current);
    if (unsaved.current !== null) {
      mutate(unsaved.current);
      unsaved.current = null;
    }
  }, [mutate]);
  // Whoever goes back to the map right away still expects the change to count.
  useEffect(() => save, [save]);
  return {
    change: (update) => {
      setDraft((before) => ({ ...before, ...update }));
      unsaved.current = { ...unsaved.current, ...update };
      clearTimeout(timer.current);
      timer.current = setTimeout(save, PAUSE);
    },
    draft,
    error,
  };
};

const Saved = (): JSX.Element => {
  const { data: routes, error } = useQuery(savedQuery);
  if (routes === undefined || routes.length === 0) {
    return (
      <p className="rounded-3xl bg-recess px-5 py-6 text-muted">
        {error?.message ?? 'Rides you bookmark show up here.'}
      </p>
    );
  }
  return (
    <ul className="card divide-y divide-line overflow-hidden">
      {routes.map((route) => (
        <li key={route.id}>
          <Link
            to="/route/$id"
            params={{ id: route.id }}
            viewTransition
            className="flex items-center gap-3.5 px-3.5 py-3 transition-colors active:bg-tint hover:bg-canvas/70"
          >
            <span className="flex h-12 w-16 shrink-0 items-end overflow-hidden rounded-xl bg-recess">
              <Hills
                heights={route.sparkline}
                min={route.minElevation}
                max={route.maxElevation}
                color={route.color}
                className="h-10"
              />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold">{route.name}</span>
              <span className="numbers mt-0.5 block truncate text-[0.875rem] text-muted">
                {formatDuration(route.duration)} · {formatDistance(route.distance)} · ↑{' '}
                {formatMetres(route.ascent)}
              </span>
            </span>
            {route.ridden ? (
              <span className="flex shrink-0 items-center gap-1.5 text-[0.875rem] font-bold text-primary">
                <CircleCheck className="size-4.5" aria-hidden />{' '}
                <span className="max-sm:sr-only">Ridden</span>
              </span>
            ) : (
              <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
};

/** The wishes that tell one profile from another. */
const inShort = ({ elevation, length, stop }: RideWishes): string =>
  [
    length.by === 'distance' ? `${length.km} km` : formatDuration(length.minutes * 60),
    ELEVATION_LABEL[elevation],
    ...(stop === 'none' ? [] : [STOP_LABEL[stop]]),
  ].join(' · ');

const Profiles = (): JSX.Element => {
  const { data: profiles = [] } = useQuery(profilesQuery);
  return (
    <ul className="card divide-y divide-line overflow-hidden">
      {profiles.map((profile) => (
        <li key={profile.id}>
          <Link
            to="/profile/$id"
            params={{ id: profile.id }}
            viewTransition
            className="flex min-h-16 items-center gap-4 px-4 transition-colors active:bg-tint hover:bg-canvas/70"
          >
            <span
              className="size-7 shrink-0 rounded-full"
              style={{ background: profile.color }}
              aria-hidden
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold">{profile.name}</span>
              <span className="numbers block truncate text-[0.875rem] text-muted">
                {inShort(profile.wishes)}
              </span>
            </span>
            <ChevronRight className="size-5 text-muted" aria-hidden />
          </Link>
        </li>
      ))}
      <li>
        <Link
          to="/profile/$id"
          params={{ id: 'new' }}
          viewTransition
          className="flex min-h-14 items-center gap-4 px-4 font-bold text-primary transition-colors hover:bg-canvas/70 active:bg-tint"
        >
          <Plus className="mx-0.5 size-6" aria-hidden /> Add a profile
        </Link>
      </li>
    </ul>
  );
};

const RiderSettings = ({ rider: stored }: { readonly rider: Rider }): JSX.Element => {
  const { draft: rider, change, error } = useSettings(stored);
  return (
    <div className="space-y-7">
      <div>
        <h3 className="mb-2.5 text-[0.9375rem] font-bold">Usual start</h3>
        <PlacePicker
          place={rider.home}
          hereLabel="Home"
          onPick={(home) => {
            change({ home });
          }}
        />
      </div>
      <Chips
        name="level"
        label="Rider type"
        options={LEVELS}
        values={[rider.level]}
        onChange={([level]) => {
          change({ level: level ?? rider.level });
        }}
      />
      <Chips
        name="bike"
        label="Bike"
        options={BIKES}
        values={[rider.bike]}
        onChange={([bike]) => {
          change({ bike: bike ?? rider.bike });
        }}
      />
      <Chips
        name="priorities"
        label="Looking for"
        multiple
        options={PRIORITIES}
        values={rider.priorities}
        onChange={(priorities) => {
          change({ priorities });
        }}
      />
      <Chips
        name="avoid"
        label="Avoiding"
        multiple
        options={AVOIDANCES}
        values={rider.avoid}
        onChange={(avoid) => {
          change({ avoid });
        }}
      />
      <Slider
        label="A usual ride"
        shown={formatDuration(rider.usualMinutes * 60)}
        min={30}
        max={360}
        step={15}
        value={rider.usualMinutes}
        onChange={(usualMinutes) => {
          change({ usualMinutes });
        }}
      />
      <SpeedSlider
        rider={rider}
        onChange={(averageSpeed) => {
          change({ averageSpeed });
        }}
      />
      {error === null ? null : <Problem>{error.message}</Problem>}
    </div>
  );
};

const Account = ({ email }: { readonly email: string }): JSX.Element => {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState(false);
  const out = useMutation({
    mutationFn: signOut,
    onSuccess: async () => {
      client.clear();
      await navigate({ to: '/sign-in' });
    },
  });
  const remove = useMutation({
    mutationFn: deleteAccount,
    onSuccess: async () => {
      client.clear();
      forgetVisit();
      await navigate({ to: '/welcome' });
    },
  });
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
      <TextButton
        tone="danger"
        onClick={() => {
          setDeleting(true);
        }}
      >
        Delete account
      </TextButton>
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
            remove.mutate(textIn(event.currentTarget, 'password'));
          }}
        >
          <p>Your profiles, routes, photos and everything odo learned about you are deleted for good.</p>
          {/* Tells password managers whose password this is. */}
          <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
          <Field
            label="Your password"
            id="current-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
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
      : `${Math.abs(faster)}% ${faster > 0 ? 'faster' : 'slower'} than expected`;
  return `From ${calibration.rides} ${calibration.rides === 1 ? 'ride' : 'rides'}: you are ${pace}.`;
};

export const You = (): JSX.Element => {
  const { data: rider } = useQuery(riderQuery);
  return (
    <Page wide title={rider === undefined ? 'You' : `Hi ${rider.name.split(' ')[0] ?? ''}`}>
      {rider === undefined ? null : <p className="mb-8 text-muted">{learned(rider)}</p>}
      <div className="grid grid-cols-1 items-start gap-x-14 gap-y-10 lg:grid-cols-2 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:tracking-[-0.015em]">
        <div className="space-y-10">
          <section>
            <h2>Your rides</h2>
            <Saved />
          </section>
          <section>
            <h2>Route profiles</h2>
            <Profiles />
          </section>
        </div>
        {rider === undefined ? null : (
          <div className="space-y-10">
            <section>
              <h2 className="mb-5!">How you ride</h2>
              <RiderSettings rider={rider} />
            </section>
            <ComputerSettings />
            <section>
              <h2>Account</h2>
              <Account email={rider.email} />
            </section>
          </div>
        )}
      </div>
    </Page>
  );
};
