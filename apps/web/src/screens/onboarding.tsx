import type { Onboarding as Answers, Place } from '@odo/contract';
import { Rider } from '@odo/contract';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { ChevronLeft, LocateFixed, MapPin } from 'lucide-react';
import { useState } from 'react';
import type { JSX, ReactNode } from 'react';

import { Button, Choices, Problem, Slider } from '#web/components/controls.tsx';
import { MapBackdrop } from '#web/components/map-backdrop.tsx';
import { request } from '#web/lib/api.ts';
import { formatDuration } from '#web/lib/format.ts';
import { AVOIDANCES, BIKES, LEVELS, PRIORITIES } from '#web/lib/options.ts';
import { currentPosition } from '#web/lib/position.ts';
import { riderQuery } from '#web/lib/queries.ts';
import { averageSpeedOf } from '#web/lib/speed.ts';

import { PlaceSearch } from './place-search.tsx';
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

const HomePlace = ({ answers, change }: StepProps): JSX.Element => {
  const [problem, setProblem] = useState<string | null>(null);
  const pick = (home: Place): void => {
    change({ home });
    setProblem(null);
  };
  const locate = async (): Promise<void> => {
    try {
      pick({ ...(await currentPosition()), label: 'Home' });
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'odo could not find your location.');
    }
  };
  return (
    <div className="space-y-4">
      {answers.home === null ? null : (
        <p className="flex items-center gap-3 rounded-2xl bg-tint px-4 py-3 font-bold">
          <MapPin className="size-5 shrink-0 text-primary" aria-hidden /> {answers.home.label}
        </p>
      )}
      <Button
        tone="quiet"
        onClick={() => {
          void locate();
        }}
      >
        <LocateFixed className="size-5" aria-hidden /> Use my location
      </Button>
      {problem === null ? null : <Problem>{problem}</Problem>}
      <PlaceSearch near={answers.home} onPick={pick} />
    </div>
  );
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
    ['You ride', named(LEVELS, [answers.level])],
    ['On', named(BIKES, [answers.bike])],
    ['Looking for', named(PRIORITIES, answers.priorities)],
    ['Usually for', formatDuration(answers.usualMinutes * 60)],
    ['Averaging', `${averageSpeedOf(answers)} km/h`],
    ['Avoiding', named(AVOIDANCES, answers.avoid)],
  ];
  return (
    <>
      <dl className="mb-6 divide-y divide-line rounded-3xl border border-line bg-white px-5">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-6 py-3.5">
            <dt className="shrink-0 text-muted">{label}</dt>
            <dd className="text-right">{value}</dd>
          </div>
        ))}
      </dl>
      <h2 className="mb-3 text-lg font-bold">Where do you usually start?</h2>
      <HomePlace answers={answers} change={change} />
    </>
  );
};

const STEPS: readonly Step[] = [
  {
    body: ({ answers, change }) => (
      <Choices
        name="level"
        label="Rider type"
        hideLabel
        columns="grid-cols-1"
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
      <Choices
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
      <Choices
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
      <Choices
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
    text: 'You can change all of it later in your profile.',
    title: 'This is you',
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
  const step = STEPS[index];
  const last = index === STEPS.length - 1;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pt-[calc(16px+env(safe-area-inset-top,0px))] md:min-h-0 md:pt-[max(16px,(100dvh-630px)*0.35)] pb-[calc(20px+env(safe-area-inset-bottom,0px))]">
      <MapBackdrop />
      <div className="flex h-11 items-center gap-3">
        <button
          type="button"
          aria-label="Back"
          className="press -ml-3 grid size-11 place-items-center rounded-full disabled:invisible"
          disabled={index === 0}
          onClick={() => {
            setIndex(index - 1);
          }}
        >
          <ChevronLeft className="size-7" aria-hidden />
        </button>
        <progress className="sr-only" value={index + 1} max={STEPS.length} aria-label="Progress" />
        <div className="flex flex-1 gap-1.5 pr-8" aria-hidden>
          {STEPS.map(({ title }, position) => (
            <span
              key={title}
              className={`h-1.5 flex-1 rounded-full transition-colors duration-200 ${position <= index ? 'bg-primary' : 'bg-line'}`}
            />
          ))}
        </div>
      </div>
      {/* Thumbs reach the bottom of a phone, but a mouse should not have to travel there. From tablets up the
          button sits right below the tallest question, so it also stays put from one step to the next. */}
      <div className="mt-8 flex-1 md:min-h-[430px] md:flex-none">
        <h1 className="text-[30px] leading-[1.12] font-bold text-balance">{step?.title}</h1>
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
              setIndex(index + 1);
            }
          }}
        >
          {last ? 'Find my first rides' : 'Continue'}
        </Button>
      </div>
    </main>
  );
};
