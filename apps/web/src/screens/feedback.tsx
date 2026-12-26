import { Rider } from '@odo/contract';
import type { FeedbackTag, Route } from '@odo/contract';
import { pointAt, toLatLon } from '@odo/engine';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Camera } from 'lucide-react';
import { useId, useState } from 'react';
import type { JSX } from 'react';

import { Button, Choices, Problem, Spinner } from '#web/components/controls.tsx';
import type { Option } from '#web/components/controls.tsx';
import { request } from '#web/lib/api.ts';
import { formatRange } from '#web/lib/format.ts';
import { sharePhoto } from '#web/lib/photo.ts';
import { riderQuery } from '#web/lib/queries.ts';

const ENJOYMENT: readonly Option<string>[] = [
  { label: '😣', value: '1' },
  { label: '😕', value: '2' },
  { label: '🙂', value: '3' },
  { label: '😀', value: '4' },
  { label: '🤩', value: '5' },
];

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
      <label className="block" htmlFor={id}>
        A photo of the way
      </label>
      <div className="flex gap-2">
        <select
          id={id}
          className="h-12 min-w-0 flex-1 rounded-2xl border border-line bg-white px-3"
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
        <label className="press flex h-12 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-tint px-4 font-bold text-primary has-focus-visible:outline-2 has-focus-visible:outline-primary">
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
        <p className="text-[15px] text-muted">Thank you. The next riders will see it.</p>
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
  const [liked, setLiked] = useState<FeedbackTag[]>([]);
  const [disliked, setDisliked] = useState<FeedbackTag[]>([]);
  const client = useQueryClient();
  const navigate = useNavigate();
  const send = useMutation({
    mutationFn: async () =>
      request('POST', '/feedback', Rider, {
        disliked,
        effort: Number(effort),
        enjoyment: Number(enjoyment),
        liked,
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
      <Choices
        name="enjoyment"
        label="The ride"
        columns="grid-cols-5 text-2xl [&_label]:justify-center [&_label]:px-0"
        options={ENJOYMENT}
        values={[enjoyment]}
        onChange={([value = '4']) => {
          setEnjoyment(value);
        }}
      />
      <Choices
        name="effort"
        label="The effort"
        columns="grid-cols-3"
        options={EFFORT}
        values={[effort]}
        onChange={([value = '0']) => {
          setEffort(value);
        }}
      />
      <Choices
        name="liked"
        label="What you liked"
        multiple
        columns="grid-cols-2"
        options={TAGS}
        values={liked}
        onChange={(values) => {
          setLiked(values);
          setDisliked(disliked.filter((tag) => !values.includes(tag)));
        }}
      />
      <Choices
        name="disliked"
        label="What you did not"
        multiple
        columns="grid-cols-2"
        options={TAGS}
        values={disliked}
        onChange={(values) => {
          setDisliked(values);
          setLiked(liked.filter((tag) => !values.includes(tag)));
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
      <button
        type="button"
        className="mx-auto block min-h-11 px-4 text-muted"
        onClick={() => {
          void navigate({ to: '/' });
        }}
      >
        End without feedback
      </button>
    </div>
  );
};
