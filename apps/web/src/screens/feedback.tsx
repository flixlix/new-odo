import { Rider } from '@odo/contract';
import type { FeedbackTag, Route } from '@odo/contract';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import type { JSX } from 'react';

import { Button, Choices, Problem } from '#web/components/controls.tsx';
import type { Option } from '#web/components/controls.tsx';
import { request } from '#web/lib/api.ts';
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
