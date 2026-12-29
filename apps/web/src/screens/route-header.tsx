import type { Place, Rider, Route } from '@odo/contract';
import { distanceBetween } from '@odo/engine';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  ChevronDown,
  ChevronLeft,
  Download,
  Ellipsis,
  Navigation,
  Pencil,
  Share,
  Spline,
} from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import type { JSX } from 'react';
import { z } from 'zod';

import { Button, Problem } from '#web/components/controls.tsx';
import { Sheet } from '#web/components/sheet.tsx';
import { WhenPicker } from '#web/components/when.tsx';
import { request } from '#web/lib/api.ts';
import { formatStart, toOffsetTime } from '#web/lib/format.ts';
import { gpxHref, riderQuery } from '#web/lib/queries.ts';
import type { RouteSource } from '#web/lib/queries.ts';
import { useDesk } from '#web/lib/use-media.ts';
import { toLocalTime } from '#web/lib/when.ts';

import { CustomRide } from './custom-ride.tsx';

type RouteHeaderProps = {
  readonly route: Route;
  readonly source: RouteSource;
  readonly startTime: string;
  readonly onStartTime: (time: string) => void;
};

const shareLink = async (id: string): Promise<'copied' | 'shared'> => {
  const { path } = await request('POST', `/routes/${id}/share`, z.object({ path: z.string() }));
  const url = new URL(path, globalThis.location.origin).href;
  if ('share' in navigator) {
    await navigator.share({ title: 'A ride from odo', url });
    return 'shared';
  }
  await globalThis.navigator.clipboard.writeText(url);
  return 'copied';
};

/** Milliseconds that a menu item says what it did, before it offers to do it again. */
const NOTE_TIME = 2500;

const ITEM =
  'flex min-h-12 w-full items-center justify-between gap-8 px-4 text-left transition-colors hover:bg-canvas active:bg-tint';

const Menu = ({
  route,
  source,
  onEdit,
}: {
  readonly route: Route;
  readonly source: RouteSource;
  readonly onEdit: () => void;
}): JSX.Element => {
  const id = useId();
  const desk = useDesk();
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    const timer = note === null ? undefined : setTimeout(setNote, NOTE_TIME, null);
    return () => {
      clearTimeout(timer);
    };
  }, [note]);
  const share = async (): Promise<void> => {
    try {
      setNote((await shareLink(route.id)) === 'copied' ? 'Link copied' : null);
    } catch (error) {
      // Closing the share sheet is a choice, not a failure.
      setNote(error instanceof DOMException && error.name === 'AbortError' ? null : 'That did not work');
    }
  };
  return (
    <>
      <button
        type="button"
        aria-label="More"
        popoverTarget={id}
        className="press grid size-11 place-items-center rounded-full hover:bg-ink/5"
      >
        <Ellipsis className="size-6" aria-hidden />
      </button>
      <div
        id={id}
        popover="auto"
        className="inset-auto top-[calc(3.75rem+env(safe-area-inset-top,0px))] right-3 m-0 min-[1100px]:right-auto min-[1100px]:left-[9.375rem] min-w-60 overflow-hidden rounded-[1.25rem] bg-white py-1.5 shadow-float menu"
      >
        {source.kind === 'own' ? (
          <button type="button" className={ITEM} popoverTarget={id} onClick={onEdit}>
            Edit route <Pencil className="size-5" aria-hidden />
          </button>
        ) : null}
        {source.kind === 'own' && desk ? (
          <Link className={ITEM} to="/draw/$id" params={{ id: route.id }}>
            Edit on map <Spline className="size-5" aria-hidden />
          </Link>
        ) : null}
        {source.kind === 'own' && desk ? (
          <Link className={ITEM} to="/ride/$id" params={{ id: route.id }}>
            Start navigation <Navigation className="size-5" aria-hidden />
          </Link>
        ) : null}
        <a className={ITEM} href={gpxHref(source)} download>
          Download GPX <Download className="size-5" aria-hidden />
        </a>
        {source.kind === 'own' ? (
          <button
            type="button"
            className={ITEM}
            onClick={() => {
              void share();
            }}
          >
            {note ?? 'Share this route'} <Share className="size-5" aria-hidden />
          </button>
        ) : null}
      </div>
    </>
  );
};

export const TimeSheet = ({
  open,
  startTime,
  onClose,
  onPick,
}: {
  readonly open: boolean;
  readonly startTime: string;
  readonly onClose: () => void;
  readonly onPick: (time: string) => void;
}): JSX.Element => {
  const [value, setValue] = useState(() => toLocalTime(new Date(startTime)));
  return (
    <Sheet title="When do you start?" open={open} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onPick(toOffsetTime(new Date(value)));
        }}
      >
        <div className="card overflow-hidden">
          <WhenPicker value={value} onChange={setValue} />
        </div>
        <p className="text-[0.9375rem] text-muted">The forecast follows the time you choose.</p>
        <Button type="submit">Set start time</Button>
      </form>
    </Sheet>
  );
};

/** Metres around home within which a route starts there. */
const AT_HOME = 200;

const startOf = ({ start }: Route, { home }: Rider): Place =>
  home !== null && distanceBetween(home, start) < AT_HOME ? home : { ...start, label: 'Start of this route' };

const EditSheet = ({
  open,
  route,
  rider,
  onClose,
}: {
  readonly open: boolean;
  readonly route: Route;
  readonly rider: Rider | undefined;
  readonly onClose: () => void;
}): JSX.Element => (
  <Sheet title="Edit route" open={open} onClose={onClose}>
    {rider === undefined ? (
      <Problem>Your settings are still loading.</Problem>
    ) : (
      <CustomRide rider={rider} route={route} start={startOf(route, rider)} />
    )}
  </Sheet>
);

export const RouteHeader = ({ route, source, startTime, onStartTime }: RouteHeaderProps): JSX.Element => {
  const [sheet, setSheet] = useState<'edit' | 'time' | null>(null);
  const { data: rider } = useQuery({ ...riderQuery, enabled: source.kind === 'own' });
  const close = (): void => {
    setSheet(null);
  };
  return (
    <header className="flex items-center gap-1 bg-canvas px-2 pt-[calc(0.375rem+env(safe-area-inset-top,0px))] pb-2 lg:pt-4 lg:pb-3">
      <Link
        to="/"
        aria-label={source.kind === 'own' ? 'Back to the map' : 'odo'}
        viewTransition
        className="press grid size-11 shrink-0 place-items-center rounded-full hover:bg-ink/5"
      >
        {source.kind === 'own' ? (
          <ChevronLeft className="size-7" aria-hidden />
        ) : (
          // Whoever opens a shared link has no map to go back to, but may wonder where they are.
          <img src="/icon.svg" alt="" className="size-8 rounded-[0.625rem]" />
        )}
      </Link>
      <div className="min-w-0 flex-1 text-center">
        <h1 className="truncate text-lg leading-tight font-bold tracking-[-0.01em]">{route.name}</h1>
        <button
          type="button"
          className="press numbers -my-1.5 inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-[0.875rem] text-muted"
          onClick={() => {
            setSheet('time');
          }}
        >
          <span className="sr-only">Starts </span>
          {formatStart(startTime)} <ChevronDown className="size-4" aria-hidden />
        </button>
      </div>
      <Menu
        route={route}
        source={source}
        onEdit={() => {
          setSheet('edit');
        }}
      />
      <TimeSheet
        open={sheet === 'time'}
        startTime={startTime}
        onClose={close}
        onPick={(time) => {
          onStartTime(time);
          close();
        }}
      />
      <EditSheet open={sheet === 'edit'} route={route} rider={rider} onClose={close} />
    </header>
  );
};
