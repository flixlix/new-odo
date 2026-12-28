import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import type { JSX } from 'react';

import { Button, Field, Problem, TextButton } from '#web/components/controls.tsx';
import { Landscape } from '#web/components/landscape.tsx';
import { signIn, signUp } from '#web/lib/api.ts';
import { riderQuery } from '#web/lib/queries.ts';
import { useTitle } from '#web/lib/use-title.ts';

export const Welcome = (): JSX.Element => {
  const [mode, setMode] = useState<'in' | 'up'>('up');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  useTitle(mode === 'up' ? 'Create your account' : 'Sign in');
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
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10 [--land:20dvh] [@media(min-height:880px)]:pb-[calc(var(--land)+2.5rem)] [@media(max-height:740px)]:py-5">
      <Landscape />
      <img src="/icon.svg" alt="" className="size-14 rounded-2xl [@media(max-height:740px)]:size-11" />
      <h1 className="mt-6 [@media(max-height:740px)]:mt-4 [@media(max-height:740px)]:text-[1.875rem] text-[2.25rem] leading-[1.05] font-bold tracking-[-0.03em] text-balance">
        {mode === 'up' ? 'Rides that fit you and the moment.' : 'Good to see you again.'}
      </h1>
      <p className="mt-3 text-lg text-pretty text-muted [@media(max-height:740px)]:mt-2 [@media(max-height:740px)]:text-base">
        {mode === 'up'
          ? 'odo plans loops from your door, with the climbs, surfaces, weather and wind you will meet.'
          : 'Your rides and profiles are where you left them.'}
      </p>
      <form
        className="mt-8 space-y-4 [@media(max-height:740px)]:mt-5 [@media(max-height:740px)]:space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          enter.mutate();
        }}
      >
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
          placeholder={mode === 'up' ? 'At least 8 characters' : undefined}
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
        <TextButton
          tone="primary"
          onClick={() => {
            setMode(mode === 'up' ? 'in' : 'up');
            enter.reset();
          }}
        >
          {mode === 'up' ? 'I already have an account' : 'I am new here'}
        </TextButton>
      </form>
    </main>
  );
};
