import type { Delivery, Route } from '@odo/contract';
import { Link, useNavigate } from '@tanstack/react-router';
import { Bike, Bookmark, BookmarkCheck, BookmarkX, Navigation, Share2 } from 'lucide-react';
import { useState } from 'react';
import type { JSX } from 'react';

import { Button, Knob, Problem, Steady, TextButton } from '#web/components/controls.tsx';
import { Sheet } from '#web/components/sheet.tsx';
import { useDelivery } from '#web/lib/computer.ts';
import { gpxHref, useUpdateRoute } from '#web/lib/queries.ts';
import type { RouteSource } from '#web/lib/queries.ts';

export type View = 'details' | 'preview';

/** Hands the track to an app such as Garmin Connect or Wahoo, or downloads it where sharing files is not possible. */
const sendTrack = async (route: Route, source: RouteSource): Promise<void> => {
  const href = gpxHref(source);
  const response = await fetch(href);
  const file = new File([await response.blob()], `${route.name}.gpx`, { type: 'application/gpx+xml' });
  if ('canShare' in navigator && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], title: route.name });
  } else {
    globalThis.location.assign(href);
  }
};

const LABEL = {
  failed: 'Send to bike computer again',
  none: 'Send to bike computer',
  sending: 'Sending to bike computer',
  sent: 'Sent to bike computer',
} as const satisfies Record<Delivery['state'], string>;

type SendTrack = {
  readonly busy: boolean;
  readonly connected: boolean;
  readonly label: string;
  readonly problem: string | null;
  readonly send: () => void;
};

/** Sends the ride to a connected bike computer, or else hands over a file for it. */
const useSendTrack = (route: Route, source: RouteSource): SendTrack => {
  const [failed, setFailed] = useState(false);
  const delivery = useDelivery(route.id, source.kind === 'own');
  const share = async (): Promise<void> => {
    try {
      await sendTrack(route, source);
      setFailed(false);
    } catch (error) {
      // Closing the share sheet is a choice, not a failure.
      setFailed(!(error instanceof DOMException && error.name === 'AbortError'));
    }
  };
  if (delivery.connected) {
    const lost = delivery.state === 'failed' ? 'The ride did not reach your bike computer.' : null;
    return {
      busy: delivery.state === 'sending',
      connected: true,
      label: LABEL[delivery.state],
      problem: delivery.error?.message ?? lost,
      send: delivery.send,
    };
  }
  return {
    busy: false,
    connected: false,
    label: LABEL.none,
    problem: failed ? 'The file could not be handed over. Try again.' : null,
    send: () => {
      void share();
    },
  };
};

const ReadySheet = ({
  route,
  open,
  onClose,
}: {
  readonly route: Route;
  readonly open: boolean;
  readonly onClose: () => void;
}): JSX.Element => {
  const navigate = useNavigate();
  const update = useUpdateRoute(route.id);
  const { busy, connected, label, problem, send } = useSendTrack(route, { id: route.id, kind: 'own' });
  return (
    <Sheet title="Ready to ride?" open={open} onClose={onClose}>
      <div className="space-y-3">
        <Button
          onClick={() => {
            void navigate({ params: { id: route.id }, to: '/ride/$id' });
          }}
        >
          <Navigation className="size-5" aria-hidden /> Start navigation
        </Button>
        <Button tone="quiet" busy={busy} onClick={send}>
          {busy ? null : <Share2 className="size-5" aria-hidden />} {label}
        </Button>
        <p className="px-2 text-center text-[0.875rem] font-normal text-muted">
          {connected
            ? 'It goes through Ride with GPS and shows up after your bike computer syncs.'
            : 'odo hands over a GPX file, which Garmin Connect, Wahoo and Hammerhead can open.'}
        </p>
        {problem === null ? null : <Problem>{problem}</Problem>}
        <TextButton
          onClick={() => {
            update.mutate({ saved: false });
            onClose();
          }}
        >
          <BookmarkX className="size-5" aria-hidden /> Remove from saved
        </TextButton>
      </div>
    </Sheet>
  );
};

/** Saving a ride turns the bookmark into a bike, and the bike takes you out. */
const SaveButton = ({ route }: { readonly route: Route }): JSX.Element => {
  const update = useUpdateRoute(route.id);
  const [ready, setReady] = useState(false);
  const icon = 'absolute inset-0 m-auto size-6.5 transition-[scale,rotate,opacity] duration-300 ease-swift';
  return (
    <>
      <button
        type="button"
        aria-label={route.saved ? 'Ride this route' : 'Save this route'}
        className="press relative size-15 shrink-0 rounded-full bg-primary text-white shadow-float hover:bg-deep"
        onClick={() => {
          if (route.saved) {
            setReady(true);
          } else {
            update.mutate({ saved: true });
          }
        }}
      >
        <Bookmark
          className={`${icon} ${route.saved ? 'opacity-0 motion-safe:scale-50 motion-safe:-rotate-45' : ''}`}
          aria-hidden
        />
        <Bike
          className={`${icon} ${route.saved ? '' : 'opacity-0 motion-safe:scale-50 motion-safe:rotate-45'}`}
          aria-hidden
        />
      </button>
      <ReadySheet
        route={route}
        open={ready}
        onClose={() => {
          setReady(false);
        }}
      />
    </>
  );
};

const VIEWS: readonly (readonly [View, string])[] = [
  ['details', 'Details'],
  ['preview', 'Preview'],
];

const ViewSwitch = ({ view, knob }: { readonly view: View; readonly knob?: string }): JSX.Element => (
  <>
    <Knob
      at={VIEWS.findIndex(([value]) => value === view)}
      of={VIEWS.length}
      {...(knob === undefined ? {} : { className: knob })}
    />
    {VIEWS.map(([value, label]) => (
      <Link
        key={value}
        to="."
        search={(previous) => ({ ...previous, view: value })}
        replace
        aria-current={value === view ? 'page' : undefined}
        className="press rounded-full px-5 py-3 text-center text-[1rem] aria-[current=page]:font-bold aria-[current=page]:text-deep"
      >
        <Steady>{label}</Steady>
      </Link>
    ))}
  </>
);

/** Floats over the page on a phone, within reach of the thumb. */
export const RouteBar = ({
  route,
  view,
  own,
}: {
  readonly route: Route;
  readonly view: View;
  readonly own: boolean;
}): JSX.Element => (
  <div
    className={`${view === 'preview' ? 'pt-2' : 'pt-10'} pointer-events-none fixed inset-x-0 bottom-0 z-10 mx-auto flex max-w-2xl items-center justify-between bg-linear-to-t from-canvas from-70% to-canvas/0 px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]`}
  >
    <nav aria-label="Route" className="pointer-events-auto segments bg-white [--inset:0.375rem] shadow-float">
      <ViewSwitch view={view} knob="bg-tint" />
    </nav>
    {own ? (
      <span className="pointer-events-auto">
        <SaveButton route={route} />
      </span>
    ) : (
      <Link
        to="/"
        className="press pointer-events-auto grid h-15 place-items-center rounded-full bg-primary px-5 font-bold whitespace-nowrap text-white shadow-float hover:bg-deep"
      >
        Plan a ride
      </Link>
    )}
  </div>
);

/** On a desk the switch belongs to the text that it changes. */
export const DeskViews = ({ view }: { readonly view: View }): JSX.Element => (
  <nav
    aria-label="Route"
    className="mx-5 mt-1 segments bg-recess [--inset:0.125rem] [&_a]:py-2 [&_a]:text-[0.9375rem] [&_a]:text-muted [&_a]:hover:text-ink [&_a]:aria-[current=page]:text-ink"
  >
    <ViewSwitch view={view} />
  </nav>
);

/** Planning ends with a saved ride or a track on the bike computer, not with navigating on a desk. */
export const DeskActions = ({
  route,
  source,
}: {
  readonly route: Route;
  readonly source: RouteSource;
}): JSX.Element => {
  const update = useUpdateRoute(route.id);
  const { busy, label, problem, send } = useSendTrack(route, source);
  const navigate = useNavigate();
  return (
    <div className="shrink-0 space-y-3 px-5 pt-3 pb-5">
      {problem === null ? null : <Problem>{problem}</Problem>}
      <div className="flex gap-2">
        {source.kind === 'own' ? (
          <Button
            tone={route.saved ? 'quiet' : 'primary'}
            className="flex-1 px-3! text-[1rem]!"
            aria-pressed={route.saved}
            onClick={() => {
              update.mutate({ saved: !route.saved });
            }}
          >
            {route.saved ? <BookmarkCheck className="size-5" aria-hidden /> : null}
            {route.saved ? 'Saved' : 'Save ride'}
          </Button>
        ) : (
          <Button
            className="flex-1 px-3! text-[1rem]!"
            onClick={() => {
              void navigate({ to: '/' });
            }}
          >
            Plan a ride
          </Button>
        )}
        <Button tone="quiet" className="flex-[1.4] px-3! text-[1rem]!" busy={busy} onClick={send}>
          {label}
        </Button>
      </div>
    </div>
  );
};
