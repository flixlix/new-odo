import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Watch } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { JSX } from 'react';

import { Button, Problem, Spinner, Switch, TextButton } from '#web/components/controls.tsx';
import {
  computerQuery,
  startConnecting,
  useDisconnect,
  useFinishConnecting,
  useUpdateComputer,
} from '#web/lib/computer.ts';

import { Page } from './page.tsx';

const HELP = 'https://support.ridewithgps.com/hc/en-us/articles/7135435357851-Send-to-Device';

const Connect = ({ url }: { readonly url: string }): JSX.Element => (
  <>
    <p className="text-muted">
      Saved rides can go to your Garmin on their own. They travel through Ride with GPS, where a free account
      is enough.
    </p>
    <Button
      tone="quiet"
      onClick={() => {
        startConnecting(url);
      }}
    >
      <Watch className="size-5" aria-hidden /> Connect with Ride with GPS
    </Button>
  </>
);

const Connected = ({ automatic }: { readonly automatic: boolean }): JSX.Element => {
  const update = useUpdateComputer();
  const disconnect = useDisconnect();
  const problem = update.error ?? disconnect.error;
  return (
    <>
      <Switch
        label="Send saved rides"
        hint="Each ride you save goes to your bike computer."
        on={update.isPending ? update.variables.automatic : automatic}
        onChange={(on) => {
          update.mutate({ automatic: on });
        }}
      />
      <p className="px-1 text-[0.9375rem] text-muted">
        One step is left if you have not done it yet:{' '}
        <a className="font-bold text-primary underline" href={HELP} target="_blank" rel="noreferrer">
          link your Garmin in Ride with GPS
        </a>
        . Rides then show up under Courses after your Garmin syncs.
      </p>
      {problem === null ? null : <Problem>{problem.message}</Problem>}
      <TextButton
        disabled={disconnect.isPending}
        onClick={() => {
          disconnect.mutate();
        }}
      >
        Disconnect
      </TextButton>
    </>
  );
};

/** Says nothing on a server that cannot reach Ride with GPS. */
export const ComputerSettings = (): JSX.Element | null => {
  const { data } = useQuery(computerQuery);
  if (data === undefined || data.connectUrl === null) {
    return null;
  }
  return (
    <section>
      <h2>Bike computer</h2>
      <div className="space-y-3">
        {data.connected ? <Connected automatic={data.automatic} /> : <Connect url={data.connectUrl} />}
      </div>
    </section>
  );
};

/** The way back from Ride with GPS. It has something to show only while it works or when it fails. */
export const ComputerScreen = (): JSX.Element => {
  const navigate = useNavigate();
  const { error, mutate } = useFinishConnecting();
  const begun = useRef(false);
  useEffect(() => {
    // The code in the address works only once.
    if (!begun.current) {
      begun.current = true;
      mutate(undefined, {
        onSuccess: () => {
          void navigate({ replace: true, to: '/you' });
        },
      });
    }
  }, [mutate, navigate]);
  return (
    <Page title="Bike computer">
      {error === null ? (
        <p className="flex items-center gap-3 text-muted">
          <Spinner /> Connecting to Ride with GPS
        </p>
      ) : (
        <div className="space-y-4">
          <Problem>{error.message}</Problem>
          <Button
            tone="quiet"
            onClick={() => {
              void navigate({ replace: true, to: '/you' });
            }}
          >
            Back to your settings
          </Button>
        </div>
      )}
    </Page>
  );
};
