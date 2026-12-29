import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import type { JSX } from 'react';

import { Button, Field, Problem, TextButton } from '#web/components/controls.tsx';
import { Landscape } from '#web/components/landscape.tsx';
import { signIn, signUp } from '#web/lib/api.ts';
import { textIn } from '#web/lib/form.ts';
import { riderQuery } from '#web/lib/queries.ts';
import { useTitle } from '#web/lib/use-title.ts';

type Mode = 'in' | 'up';

const Entrance = ({ mode }: { readonly mode: Mode }): JSX.Element => {
  useTitle(mode === 'up' ? 'Create your account' : 'Sign in');
  const client = useQueryClient();
  const navigate = useNavigate();
  const typed = useRouterState({ select: ({ location }) => location.state.email });
  const enter = useMutation({
    mutationFn: async (form: HTMLFormElement) => {
      const credentials = { email: textIn(form, 'email'), password: textIn(form, 'password') };
      await (mode === 'up' ? signUp({ ...credentials, name: textIn(form, 'name') }) : signIn(credentials));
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
          enter.mutate(event.currentTarget);
        }}
      >
        {mode === 'up' ? (
          <Field label="Name" id="name" name="name" autoComplete="name" required maxLength={80} />
        ) : null}
        <Field
          label="Email"
          id="email"
          name="email"
          type="email"
          autoComplete={mode === 'up' ? 'email' : 'username'}
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={typed}
          required
        />
        <Field
          label="Password"
          id={mode === 'up' ? 'new-password' : 'current-password'}
          name="password"
          type="password"
          autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
          minLength={8}
          placeholder={mode === 'up' ? 'At least 8 characters' : undefined}
          required
        />
        {enter.error === null ? null : <Problem>{enter.error.message}</Problem>}
        <Button type="submit" busy={enter.isPending}>
          {mode === 'up' ? 'Create account' : 'Sign in'}
        </Button>
        <TextButton
          tone="primary"
          onClick={({ currentTarget: { form } }) => {
            void navigate({
              state: form === null ? {} : { email: textIn(form, 'email') },
              to: mode === 'up' ? '/sign-in' : '/welcome',
            });
          }}
        >
          {mode === 'up' ? 'I already have an account' : 'I am new here'}
        </TextButton>
      </form>
    </main>
  );
};

/*
 * A page each, with fields of its own: a password manager that saw a field ask for a new password goes on
 * treating it as one, even after it asks for the current password.
 */
export const Welcome = (): JSX.Element => <Entrance key="up" mode="up" />;
export const SignIn = (): JSX.Element => <Entrance key="in" mode="in" />;
