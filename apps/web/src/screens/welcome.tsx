import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import type { JSX } from 'react';

import { Button, Field, Problem, Segmented } from '#web/components/controls.tsx';
import { MapBackdrop } from '#web/components/map-backdrop.tsx';
import { signIn, signUp } from '#web/lib/api.ts';
import { riderQuery } from '#web/lib/queries.ts';

const MODES = [
  { label: 'Create account', value: 'up' },
  { label: 'Sign in', value: 'in' },
] as const;

export const Welcome = (): JSX.Element => {
  const [mode, setMode] = useState<'in' | 'up'>('up');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const client = useQueryClient();
  const navigate = useNavigate();
  const enter = useMutation({
    mutationFn: async () => {
      await (mode === 'up' ? signUp({ email, name, password }) : signIn({ email, password }));
      client.clear();
      return client.query(riderQuery);
    },
    onSuccess: async (rider) => navigate({ to: rider.onboarded ? '/' : '/onboarding' }),
  });
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      <MapBackdrop />
      <img src="/icon.svg" alt="" className="size-16 rounded-[18px]" />
      <h1 className="mt-6 text-[34px] leading-[1.1] font-bold text-balance">
        Rides that fit you and the moment.
      </h1>
      <p className="mt-3 text-lg text-muted text-pretty">
        odo plans loops from your door, with the climbs, surfaces, weather and wind you will meet.
      </p>
      <form
        className="mt-8 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          enter.mutate();
        }}
      >
        <Segmented
          name="mode"
          label="Account"
          options={MODES}
          value={mode}
          onChange={(next) => {
            setMode(next);
            enter.reset();
          }}
        />
        {mode === 'up' ? (
          <Field
            label="Name"
            name="name"
            autoComplete="name"
            required
            maxLength={80}
            value={name}
            onChange={(event) => {
              setName(event.currentTarget.value);
            }}
          />
        ) : null}
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          required
          value={email}
          onChange={(event) => {
            setEmail(event.currentTarget.value);
          }}
        />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
          minLength={8}
          required
          value={password}
          onChange={(event) => {
            setPassword(event.currentTarget.value);
          }}
        />
        {enter.error === null ? null : <Problem>{enter.error.message}</Problem>}
        <Button type="submit" busy={enter.isPending}>
          {mode === 'up' ? 'Create account' : 'Sign in'}
        </Button>
      </form>
    </main>
  );
};
