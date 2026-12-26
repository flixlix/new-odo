import type { Route } from '@odo/contract';
import { Link, useNavigate } from '@tanstack/react-router';
import { Bike, Bookmark, BookmarkX, Navigation, Share2 } from 'lucide-react';
import { useState } from 'react';
import type { JSX } from 'react';

import { Button, Problem } from '#web/components/controls.tsx';
import { Sheet } from '#web/components/sheet.tsx';
import { gpxHref, useUpdateRoute } from '#web/lib/queries.ts';

export type View = 'details' | 'preview';

/** Hands the track to an app such as Garmin Connect or Wahoo, or downloads it where sharing files is not possible. */
const sendTrack = async (route: Route): Promise<void> => {
  const href = gpxHref({ id: route.id, kind: 'own' });
  const response = await fetch(href);
  const file = new File([await response.blob()], `${route.name}.gpx`, { type: 'application/gpx+xml' });
  if ('canShare' in navigator && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], title: route.name });
  } else {
    globalThis.location.assign(href);
  }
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
  const [failed, setFailed] = useState(false);
  const send = async (): Promise<void> => {
    try {
      await sendTrack(route);
      setFailed(false);
    } catch (error) {
      setFailed(!(error instanceof DOMException && error.name === 'AbortError'));
    }
  };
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
        <Button
          tone="quiet"
          onClick={() => {
            void send();
          }}
        >
          <Share2 className="size-5" aria-hidden /> Send to bike computer
        </Button>
        <p className="px-2 text-center text-[14px] font-normal text-muted">
          odo hands over a GPX file, which Garmin Connect, Wahoo and Hammerhead can open.
        </p>
        {failed ? <Problem>The file could not be handed over. Try again.</Problem> : null}
        <button
          type="button"
          className="press mx-auto flex min-h-11 items-center gap-2 px-4 text-muted"
          onClick={() => {
            update.mutate({ saved: false });
            onClose();
          }}
        >
          <BookmarkX className="size-5" aria-hidden /> Remove from saved
        </button>
      </div>
    </Sheet>
  );
};

/** Saving a ride turns the bookmark into a bike, and the bike takes you out. */
export const SaveButton = ({ route }: { readonly route: Route }): JSX.Element => {
  const update = useUpdateRoute(route.id);
  const [ready, setReady] = useState(false);
  const icon = 'absolute inset-0 m-auto size-6.5 transition-[scale,rotate,opacity] duration-300 ease-swift';
  return (
    <>
      <button
        type="button"
        aria-label={route.saved ? 'Ride this route' : 'Save this route'}
        className="press relative size-15 shrink-0 rounded-full bg-primary text-white shadow-float"
        onClick={() => {
          if (route.saved) {
            setReady(true);
          } else {
            update.mutate({ saved: true });
          }
        }}
      >
        <Bookmark className={`${icon} ${route.saved ? 'scale-50 -rotate-45 opacity-0' : ''}`} aria-hidden />
        <Bike className={`${icon} ${route.saved ? '' : 'scale-50 rotate-45 opacity-0'}`} aria-hidden />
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

export const RouteBar = ({
  route,
  view,
  own,
}: {
  readonly route: Route;
  readonly view: View;
  readonly own: boolean;
}): JSX.Element => (
  <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex items-center justify-between px-5 pb-[calc(20px+env(safe-area-inset-bottom,0px))]">
    <nav aria-label="Route" className="pointer-events-auto flex rounded-full bg-white p-1.5 shadow-float">
      {VIEWS.map(([value, label]) => (
        <Link
          key={value}
          to="."
          search={(previous) => ({ ...previous, view: value })}
          replace
          aria-current={value === view ? 'page' : undefined}
          className="press rounded-full px-5 py-3 text-[16px] transition-colors duration-200 aria-[current=page]:bg-tint aria-[current=page]:font-bold aria-[current=page]:text-primary"
        >
          {label}
        </Link>
      ))}
    </nav>
    {own ? (
      <span className="pointer-events-auto">
        <SaveButton route={route} />
      </span>
    ) : null}
  </div>
);
