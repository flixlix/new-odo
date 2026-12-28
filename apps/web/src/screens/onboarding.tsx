import type { Onboarding as Answers } from '@odo/contract';
import { Rider } from '@odo/contract';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { ChevronLeft } from 'lucide-react';
import { useState } from 'react';
import type { JSX, ReactNode } from 'react';

import { Button, Chips, Problem, Rows, Slider } from '#web/components/controls.tsx';
import { MapBackdrop } from '#web/components/map-backdrop.tsx';
import { request } from '#web/lib/api.ts';
import { formatDuration } from '#web/lib/format.ts';
import { AVOIDANCES, BIKES, LEVELS, PRIORITIES } from '#web/lib/options.ts';
import { riderQuery } from '#web/lib/queries.ts';
import { averageSpeedOf } from '#web/lib/speed.ts';
import { useTitle } from '#web/lib/use-title.ts';

import { PlacePicker } from './place-picker.tsx';
import { SpeedSlider } from './speed.tsx';

const FIRST: Answers = {
  avoid: [],
  bike: 'gravel',
  home: null,
  level: 'intermediate',
  priorities: ['nature'],
  averageSpeed: null,
  usualMinutes: 120,
};

type StepProps = { readonly answers: Answers; readonly change: (answers: Partial<Answers>) => void };

type Step = {
  readonly title: string;
  readonly text: string;
  readonly body: (props: StepProps) => ReactNode;
};

const named = <Value extends string>(
  options: readonly { readonly value: Value; readonly label: string }[],
  values: readonly Value[],
): string =>
  options
    .filter(({ value }) => values.includes(value))
    .map(({ label }) => label)
    .join(', ') || 'Nothing in particular';

const Summary = ({ answers, change }: StepProps): JSX.Element => {
  const rows: readonly (readonly [string, string])[] = [
    ['Rider type', named(LEVELS, [answers.level])],
    ['Bike', named(BIKES, [answers.bike])],
    ['Looking for', named(PRIORITIES, answers.priorities)],
    ['A usual ride', formatDuration(answers.usualMinutes * 60)],
    ['Average speed', `${averageSpeedOf(answers)} km/h`],
    ['Avoiding', named(AVOIDANCES, answers.avoid)],
  ];
  return (
    <>
      <PlacePicker
        place={answers.home}
        hereLabel="Home"
        onPick={(home) => {
          change({ home });
        }}
      />
      <h2 className="mt-8 mb-3 text-lg font-bold">This is you</h2>
      <dl className="card divide-y divide-line px-5">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-6 py-3">
            <dt className="shrink-0 text-muted">{label}</dt>
            <dd className="numbers text-right font-bold">{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
};

const STEPS: readonly Step[] = [
  {
    body: ({ answers, change }) => (
      <Rows
        name="level"
        label="Rider type"
        hideLabel
        options={LEVELS}
        values={[answers.level]}
        onChange={([level = 'intermediate']) => {
          change({ level });
        }}
      />
    ),
    text: 'odo uses this for times and difficulty, and learns the rest from your rides.',
    title: 'What kind of rider are you?',
  },
  {
    body: ({ answers, change }) => (
      <Rows
        name="bike"
        label="Bike"
        hideLabel
        options={BIKES}
        values={[answers.bike]}
        onChange={([bike = 'gravel']) => {
          change({ bike });
        }}
      />
    ),
    text: 'You can pick another one for a single ride later.',
    title: 'What do you ride?',
  },
  {
    body: ({ answers, change }) => (
      <Chips
        name="priorities"
        label="Priorities"
        hideLabel
        multiple
        options={PRIORITIES}
        values={answers.priorities}
        onChange={(priorities) => {
          change({ priorities });
        }}
      />
    ),
    text: 'Choose as many as you like.',
    title: 'What makes a ride a good one?',
  },
  {
    body: ({ answers, change }) => (
      <div className="space-y-8">
        <Slider
          label="A usual ride"
          shown={formatDuration(answers.usualMinutes * 60)}
          min={30}
          max={360}
          step={15}
          value={answers.usualMinutes}
          onChange={(usualMinutes) => {
            change({ usualMinutes });
          }}
        />
        <SpeedSlider
          rider={answers}
          onChange={(averageSpeed) => {
            change({ averageSpeed });
          }}
        />
      </div>
    ),
    text: 'Time in the saddle, without the coffee.',
    title: 'How long are you usually out?',
  },
  {
    body: ({ answers, change }) => (
      <Chips
        name="avoid"
        label="Avoid"
        hideLabel
        multiple
        options={AVOIDANCES}
        values={answers.avoid}
        onChange={(avoid) => {
          change({ avoid });
        }}
      />
    ),
    text: 'Choose as many as you like, or none.',
    title: 'What do you rather avoid?',
  },
  {
    body: ({ answers, change }) => <Summary answers={answers} change={change} />,
    text: 'odo plans loops from your door. You can change all of this later.',
    title: 'Where do you usually start?',
  },
];

export const Onboarding = (): JSX.Element => {
  const [answers, setAnswers] = useState(FIRST);
  const [index, setIndex] = useState(0);
  const client = useQueryClient();
  const navigate = useNavigate();
  const finish = useMutation({
    mutationFn: async () => request('POST', '/rider/onboarding', Rider, answers),
    onSuccess: async (rider) => {
      client.setQueryData(riderQuery.queryKey, rider);
      await client.invalidateQueries({ queryKey: ['profiles'] });
      await navigate({ to: '/' });
    },
  });
  useTitle('Welcome');
  const step = STEPS[index];
  const last = index === STEPS.length - 1;
  const go = (next: number): void => {
    setIndex(next);
    // Every question starts at its title, however far the last one was scrolled.
    globalThis.scrollTo(0, 0);
  };
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pt-[calc(1rem+env(safe-area-inset-top,0px))] md:min-h-0 md:pt-[max(1rem,(100dvh-39.375rem)*0.35)] pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
      <MapBackdrop />
      <div className="flex h-11 items-center gap-3">
        {/* There from the start, unseen, and as wide as the gap at the other end, so that the bar stays put. */}
        <button
          type="button"
          aria-label="Back"
          className={`press -ml-3 grid size-11 place-items-center rounded-full ${index === 0 ? 'invisible' : ''}`}
          onClick={() => {
            go(index - 1);
          }}
        >
          <ChevronLeft className="size-7" aria-hidden />
        </button>
        <progress className="sr-only" value={index + 1} max={STEPS.length} aria-label="Progress" />
        <div className="mr-11 flex flex-1 gap-1.5" aria-hidden>
          {STEPS.map(({ title }, position) => (
            <span
              key={title}
              className={`h-1.5 flex-1 rounded-full transition-colors duration-200 ${position <= index ? 'bg-primary' : 'bg-[#d5dcd6]'}`}
            />
          ))}
        </div>
      </div>
      {/* Thumbs reach the bottom of a phone, but a mouse should not have to travel there. From tablets up the
          button sits right below the tallest question, so it also stays put from one step to the next. */}
      <div className="mt-8 flex-1 md:min-h-[26.875rem] md:flex-none">
        <h1 className="text-[1.875rem] leading-[1.1] font-bold tracking-[-0.025em] text-balance">
          {step?.title}
        </h1>
        <p className="mt-2 mb-7 text-muted">{step?.text}</p>
        {step?.body({
          answers,
          change: (update) => {
            setAnswers({ ...answers, ...update });
          },
        })}
      </div>
      <div className="mt-8 space-y-3">
        {finish.error === null ? null : <Problem>{finish.error.message}</Problem>}
        <Button
          busy={finish.isPending}
          disabled={last && answers.home === null}
          onClick={() => {
            if (last) {
              finish.mutate();
            } else {
              go(index + 1);
            }
          }}
        >
          {last ? 'Find my first rides' : 'Continue'}
        </Button>
      </div>
    </main>
  );
};
