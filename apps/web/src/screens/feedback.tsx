import { Rider } from '@odo/contract';
import type { FeedbackTag, Route } from '@odo/contract';
import { pointAt, toLatLon } from '@odo/engine';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Camera, ThumbsDown, ThumbsUp } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useId, useState } from 'react';
import type { JSX } from 'react';

import { Button, Problem, Segmented, Spinner, TextButton } from '#web/components/controls.tsx';
import type { Option } from '#web/components/controls.tsx';
import { request } from '#web/lib/api.ts';
import { formatRange } from '#web/lib/format.ts';
import { sharePhoto } from '#web/lib/photo.ts';
import { riderQuery } from '#web/lib/queries.ts';

const ENJOYMENT = [
  ['1', '😣', 'Awful'],
  ['2', '😕', 'Not great'],
  ['3', '🙂', 'Fine'],
  ['4', '😀', 'Good'],
  ['5', '🤩', 'Amazing'],
] as const;

const EFFORT: readonly Option<string>[] = [
  { label: 'Too easy', value: '-2' },
  { label: 'Just right', value: '0' },
  { label: 'Too hard', value: '2' },
];

const TAGS: readonly Option<FeedbackTag>[] = [
  { label: 'Scenery', value: 'scenery' },
  { label: 'Quiet roads', value: 'quiet' },
  { label: 'Surface', value: 'surface' },
  { label: 'Climbs', value: 'climbs' },
  { label: 'Stops', value: 'stops' },
  { label: 'Flow', value: 'flow' },
];

/** Five faces on one line. The chosen one is large and named, so that nobody has to guess what it stands for. */
const Faces = ({
  value,
  onChange,
}: {
  readonly value: string;
  readonly onChange: (value: string) => void;
}): JSX.Element => (
  <fieldset className="card px-3 pt-3 pb-3.5 text-center">
    <legend className="sr-only">The ride</legend>
    <div className="flex justify-between">
      {ENJOYMENT.map(([mark, face, name]) => (
        <label
          key={mark}
          className="press grid size-14 cursor-pointer place-items-center rounded-full text-[1.875rem] leading-none has-focus-visible:outline-2 has-focus-visible:outline-primary *:transition-[scale,opacity,filter] *:duration-200 *:ease-swift not-has-checked:*:opacity-55 not-has-checked:*:grayscale-[0.7] has-checked:*:scale-130 motion-reduce:*:transition-none"
        >
          <input
            type="radio"
            name="enjoyment"
            className="sr-only"
            aria-label={name}
            checked={mark === value}
            onChange={() => {
              onChange(mark);
            }}
          />
          <span aria-hidden>{face}</span>
        </label>
      ))}
    </div>
    <p className="mt-1 font-bold" aria-hidden>
      {ENJOYMENT.find(([mark]) => mark === value)?.[2]}
    </p>
  </fieldset>
);

type Opinion = 'disliked' | 'liked';

const THUMBS: readonly (readonly [Opinion, LucideIcon, string, string])[] = [
  ['liked', ThumbsUp, 'Good', 'aria-pressed:bg-primary'],
  ['disliked', ThumbsDown, 'Bad', 'aria-pressed:bg-danger'],
];

/** One line for each thing worth a word, with a thumb up or down, or none. */
const Opinions = ({
  opinions,
  onChange,
}: {
  readonly opinions: ReadonlyMap<FeedbackTag, Opinion>;
  readonly onChange: (tag: FeedbackTag, opinion: Opinion | null) => void;
}): JSX.Element => (
  <section>
    <h3 className="mb-2.5 text-[0.9375rem] font-bold">What stood out?</h3>
    <ul className="card divide-y divide-line px-4">
      {TAGS.map(({ label, value }) => (
        <li key={value} className="flex min-h-13 items-center gap-1.5 *:last:-mr-2">
          <span className="flex-1">{label}</span>
          {THUMBS.map(([opinion, Icon, name, look]) => {
            const on = opinions.get(value) === opinion;
            return (
              <button
                key={opinion}
                type="button"
                aria-label={`${label}: ${name}`}
                aria-pressed={on}
                className={`press grid size-10 place-items-center rounded-full text-muted aria-pressed:text-white ${look}`}
                onClick={() => {
                  onChange(value, on ? null : opinion);
                }}
              >
                <Icon className="size-5" aria-hidden />
              </button>
            );
          })}
        </li>
      ))}
    </ul>
  </section>
);

/** Photos belong to a place, so the rider says on which part of the way this one was taken. */
const AddPhoto = ({ route }: { readonly route: Route }): JSX.Element => {
  const id = useId();
  const [section, setSection] = useState(0);
  const share = useMutation({
    mutationFn: async (file: File) => {
      const part = route.sections[section];
      const at = part === undefined ? 0 : (part.from + part.to) / 2;
      await sharePhoto(file, toLatLon(pointAt(route.track, at)));
    },
  });
  return (
    <div className="space-y-3">
      <label className="block text-[0.9375rem] font-bold" htmlFor={id}>
        A photo of the way
      </label>
      <div className="flex gap-2">
        <select
          id={id}
          className="h-12 min-w-0 flex-1 rounded-2xl bg-white px-3 shadow-[inset_0_0_0_1px_#cfd7d1]"
          value={section}
          onChange={(event) => {
            setSection(Number(event.currentTarget.value));
          }}
        >
          {route.sections.map(({ from, name, to }, index) => (
            <option key={from} value={index}>
              {name}, {formatRange(from, to)}
            </option>
          ))}
        </select>
        <label className="press flex h-12 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-tint px-4 font-bold text-deep has-focus-visible:outline-2 has-focus-visible:outline-primary">
          {share.isPending ? <Spinner /> : <Camera className="size-5" aria-hidden />}
          Add a photo
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={share.isPending}
            onChange={(event) => {
              const file = event.currentTarget.files?.item(0) ?? null;
              if (file !== null) {
                share.mutate(file);
              }
            }}
          />
        </label>
      </div>
      {share.isSuccess ? (
        <p className="text-[0.9375rem] text-muted">Thank you. The next riders will see it.</p>
      ) : null}
      {share.isError ? <Problem>This photo could not be shared. Try another one.</Problem> : null}
    </div>
  );
};

type FeedbackProps = {
  readonly route: Route;
  /** When the ride began, in milliseconds. */
  readonly started: number;
  /** Only a finished ride says something about the rider's pace. */
  readonly finished: boolean;
};

/** The end of one ride and the start of better ones. */
export const Feedback = ({ route, started, finished }: FeedbackProps): JSX.Element => {
  const [enjoyment, setEnjoyment] = useState('4');
  const [effort, setEffort] = useState('0');
  const [opinions, setOpinions] = useState<ReadonlyMap<FeedbackTag, Opinion>>(new Map());
  const tagged = (opinion: Opinion): FeedbackTag[] =>
    [...opinions].filter(([, given]) => given === opinion).map(([tag]) => tag);
  const client = useQueryClient();
  const navigate = useNavigate();
  const send = useMutation({
    mutationFn: async () =>
      request('POST', '/feedback', Rider, {
        disliked: tagged('disliked'),
        effort: Number(effort),
        enjoyment: Number(enjoyment),
        liked: tagged('liked'),
        minutes: finished ? Math.max(1, Math.round((Date.now() - started) / 60_000)) : null,
        note: '',
        routeId: route.id,
      }),
    onSuccess: async (rider) => {
      client.setQueryData(riderQuery.queryKey, rider);
      await client.invalidateQueries({ queryKey: ['saved'] });
      await navigate({ to: '/' });
    },
  });
  return (
    <div className="space-y-6">
      <Faces value={enjoyment} onChange={setEnjoyment} />
      <Segmented name="effort" label="The effort" options={EFFORT} value={effort} onChange={setEffort} />
      <Opinions
        opinions={opinions}
        onChange={(tag, opinion) => {
          const next = new Map(opinions);
          if (opinion === null) {
            next.delete(tag);
          } else {
            next.set(tag, opinion);
          }
          setOpinions(next);
        }}
      />
      <AddPhoto route={route} />
      {send.error === null ? null : <Problem>{send.error.message}</Problem>}
      <Button
        busy={send.isPending}
        onClick={() => {
          send.mutate();
        }}
      >
        Finish
      </Button>
      <TextButton
        onClick={() => {
          void navigate({ to: '/' });
        }}
      >
        End without feedback
      </TextButton>
    </div>
  );
};
