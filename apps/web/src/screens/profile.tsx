import type { Moment, RouteProfile, RouteProfileInput } from '@odo/contract';
import { colors } from '@odo/map-style';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import type { JSX } from 'react';

import { Button, Choices, Field, Problem, Slider, Spinner } from '#web/components/controls.tsx';
import type { Option } from '#web/components/controls.tsx';
import { profilesQuery, useDeleteProfile, useSaveProfile } from '#web/lib/queries.ts';

import { Page } from './page.tsx';
import { WishesForm } from './wishes.tsx';

const SWATCHES: readonly string[] = [
  colors.profileSwim,
  colors.profileFast,
  colors.profileChill,
  colors.profileElevation,
  '#D9A41B',
  '#C2577B',
  '#3E6FB0',
];

const FRESH: RouteProfileInput = {
  color: '#D9A41B',
  moment: null,
  name: '',
  wishes: {
    bike: null,
    direction: 'any',
    elevation: 'rolling',
    length: { by: 'duration', minutes: 120 },
    quiet: true,
    stop: 'none',
    surface: 'mixed',
  },
};

const DAYS: readonly Option<string>[] = [
  { label: 'Mon', value: '1' },
  { label: 'Tue', value: '2' },
  { label: 'Wed', value: '3' },
  { label: 'Thu', value: '4' },
  { label: 'Fri', value: '5' },
  { label: 'Sat', value: '6' },
  { label: 'Sun', value: '0' },
];

const MomentForm = ({
  moment,
  onChange,
}: {
  readonly moment: Moment | null;
  readonly onChange: (moment: Moment | null) => void;
}): JSX.Element => (
  <div className="space-y-4">
    <Choices
      name="days"
      label="Show this first on"
      multiple
      columns="grid-cols-4"
      options={DAYS}
      values={(moment?.days ?? []).map(String)}
      onChange={(days) => {
        onChange(
          days.length === 0
            ? null
            : { days: days.map(Number), fromHour: moment?.fromHour ?? 8, toHour: moment?.toHour ?? 20 },
        );
      }}
    />
    {moment === null ? null : (
      <>
        <Slider
          label="From"
          shown={`${moment.fromHour}:00`}
          min={0}
          max={23}
          step={1}
          value={moment.fromHour}
          onChange={(fromHour) => {
            onChange({ ...moment, fromHour, toHour: Math.max(moment.toHour, fromHour + 1) });
          }}
        />
        <Slider
          label="Until"
          shown={`${moment.toHour}:00`}
          min={1}
          max={24}
          step={1}
          value={moment.toHour}
          onChange={(toHour) => {
            onChange({ ...moment, fromHour: Math.min(moment.fromHour, toHour - 1), toHour });
          }}
        />
      </>
    )}
  </div>
);

const ProfileForm = ({ profile }: { readonly profile: RouteProfile | null }): JSX.Element => {
  const [draft, setDraft] = useState<RouteProfileInput>(profile ?? FRESH);
  const navigate = useNavigate();
  const save = useSaveProfile();
  const remove = useDeleteProfile();
  const done = {
    onSuccess: () => {
      void navigate({ to: '/' });
    },
  };
  const { color, moment, name, wishes } = draft;
  const error = save.error ?? remove.error;
  return (
    <form
      className="space-y-7"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({ id: profile?.id ?? null, input: { color, moment, name, wishes } }, done);
      }}
    >
      <Field
        label="Name"
        required
        maxLength={40}
        placeholder="After work"
        value={name}
        onChange={(event) => {
          setDraft({ ...draft, name: event.currentTarget.value });
        }}
      />
      <fieldset>
        <legend className="mb-2 text-[15px] font-bold">Colour</legend>
        <div className="flex flex-wrap gap-2">
          {SWATCHES.map((swatch) => (
            <label
              key={swatch}
              className="press grid size-11 cursor-pointer place-items-center rounded-full border-2 border-transparent has-checked:border-ink has-focus-visible:outline-2 has-focus-visible:outline-primary"
            >
              <input
                type="radio"
                name="color"
                className="sr-only"
                aria-label={swatch}
                checked={swatch.toLowerCase() === color.toLowerCase()}
                onChange={() => {
                  setDraft({ ...draft, color: swatch });
                }}
              />
              <span className="size-8 rounded-full" style={{ background: swatch }} />
            </label>
          ))}
        </div>
      </fieldset>
      <WishesForm
        wishes={wishes}
        onChange={(next) => {
          setDraft({ ...draft, wishes: next });
        }}
      />
      <MomentForm
        moment={moment}
        onChange={(next) => {
          setDraft({ ...draft, moment: next });
        }}
      />
      {error === null ? null : <Problem>{error.message}</Problem>}
      <Button type="submit" busy={save.isPending}>
        Save profile
      </Button>
      {profile === null ? null : (
        <button
          type="button"
          className="mx-auto block min-h-11 px-4 text-danger"
          disabled={remove.isPending}
          onClick={() => {
            remove.mutate(profile.id, done);
          }}
        >
          Delete this profile
        </button>
      )}
    </form>
  );
};

export const ProfileScreen = ({ id }: { readonly id: string }): JSX.Element => {
  const { data: profiles } = useQuery(profilesQuery);
  if (id === 'new') {
    return (
      <Page title="New profile">
        <ProfileForm profile={null} />
      </Page>
    );
  }
  const profile = profiles?.find((entry) => entry.id === id);
  if (profile === undefined) {
    return (
      <Page title="Profile">
        {profiles === undefined ? <Spinner /> : <Problem>This profile no longer exists.</Problem>}
      </Page>
    );
  }
  return (
    <Page title={profile.name}>
      <ProfileForm profile={profile} />
    </Page>
  );
};
