import type { Rider, Route } from '@odo/contract';
import { nameRoute, unpavedShare } from '@odo/engine';
import { useQuery } from '@tanstack/react-query';
import { Link, useBlocker, useNavigate } from '@tanstack/react-router';
import { ChevronDown, ChevronLeft } from 'lucide-react';
import { useRef, useState } from 'react';
import type { JSX } from 'react';

import { Button, Problem, Spinner, TextButton } from '#web/components/controls.tsx';
import { Sheet } from '#web/components/sheet.tsx';
import { formatStart } from '#web/lib/format.ts';
import { riderQuery, routeQuery, useSaveDrawn } from '#web/lib/queries.ts';
import { useDesk } from '#web/lib/use-media.ts';
import { useTitle } from '#web/lib/use-title.ts';
import { Lost } from '#web/screens/lost.tsx';
import { Page } from '#web/screens/page.tsx';
import { TimeSheet } from '#web/screens/route-header.tsx';

import { Canvas } from './canvas.tsx';
import { packRoute } from './pack.ts';
import { Panel } from './panel.tsx';
import type { Drawn } from './use-drawing.ts';
import { usePlanner } from './use-planner.ts';
import type { PlannerState } from './use-planner.ts';

const Header = ({
  back,
  planner: { name, setName, setStartTime, startTime },
  proposal,
}: {
  /** The ride that is being edited, if there is one. */
  readonly back: string | null;
  readonly planner: PlannerState;
  readonly proposal: string;
}): JSX.Element => {
  const [open, setOpen] = useState(false);
  const look = 'press grid size-11 shrink-0 place-items-center rounded-full hover:bg-ink/5';
  return (
    <header className="flex items-center gap-1 px-2 pt-4 pb-3">
      {back === null ? (
        <Link to="/" aria-label="Back to the map" className={look}>
          <ChevronLeft className="size-7" aria-hidden />
        </Link>
      ) : (
        <Link to="/route/$id" params={{ id: back }} aria-label="Back to the ride" className={look}>
          <ChevronLeft className="size-7" aria-hidden />
        </Link>
      )}
      <div className="min-w-0 flex-1 pr-11 text-center">
        <input
          aria-label="Name of the ride"
          placeholder={proposal}
          maxLength={80}
          className="w-full truncate rounded-lg bg-transparent text-center text-lg! leading-tight font-bold tracking-[-0.01em] outline-none placeholder:text-ink hover:bg-ink/5 focus:bg-white focus:shadow-chosen"
          value={name}
          onChange={(event) => {
            setName(event.currentTarget.value);
          }}
        />
        <button
          type="button"
          className="press numbers -my-1.5 inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-[0.875rem] text-muted"
          onClick={() => {
            setOpen(true);
          }}
        >
          <span className="sr-only">Starts </span>
          {formatStart(startTime)} <ChevronDown className="size-4" aria-hidden />
        </button>
      </div>
      <TimeSheet
        key={startTime}
        open={open}
        startTime={startTime}
        onClose={() => {
          setOpen(false);
        }}
        onPick={(time) => {
          setStartTime(time);
          setOpen(false);
        }}
      />
    </header>
  );
};

/** What odo would call this ride. It stays the same while only the hour changes. */
const proposalFor = (drawn: Drawn | null): string => {
  if (drawn === null) {
    return 'New ride';
  }
  const { route } = drawn;
  const [stop] = route.stops;
  const share = (kind: string): number =>
    route.sections.filter((part) => part.kind === kind).reduce((sum, { from, to }) => sum + to - from, 0) /
    route.distance;
  // Every ride passes houses, so they only name one that hardly leaves them.
  const [most] = route.sections
    .filter(({ kind }) => kind !== 'town' || share(kind) > 0.6)
    .toSorted((a, b) => share(b.kind) - share(a.kind));
  return nameRoute({
    ascent: route.ascent,
    distance: route.distance,
    mainKind: most?.kind ?? 'flat',
    seed: Math.round(route.distance / 1000),
    startHour: 12,
    stopName: stop?.label ?? null,
    unpavedShare: unpavedShare(route),
    wishes: route.wishes,
  }).slice(0, 80);
};

const Leaving = ({
  onStay,
  onLeave,
}: {
  readonly onStay: () => void;
  readonly onLeave: () => void;
}): JSX.Element => (
  <Sheet title="Leave without saving?" open onClose={onStay}>
    <p className="mb-5 text-muted">What you drew since you last saved would be gone.</p>
    <Button onClick={onStay}>Keep drawing</Button>
    <TextButton tone="danger" className="mt-3" onClick={onLeave}>
      Leave without saving
    </TextButton>
  </Sheet>
);

/** The panel on the left, and the map with the heights on all the rest. */
const Studio = ({
  rider,
  route,
}: {
  readonly rider: Rider;
  readonly route: Route | undefined;
}): JSX.Element => {
  const planner = usePlanner(rider, route);
  const { drawing, editor, name, preferences, startTime } = planner;
  const { drawn } = drawing;
  const proposal = proposalFor(drawn);
  const save = useSaveDrawn();
  const navigate = useNavigate();
  const saved = useRef(false);
  const blocker = useBlocker({
    enableBeforeUnload: () => editor.canUndo && !saved.current,
    shouldBlockFn: () => editor.canUndo && !saved.current,
    withResolver: true,
  });
  useTitle(name === '' ? 'Draw a ride' : name);
  const store = (): void => {
    if (drawn === null) {
      return;
    }
    const paper = {
      name: name.trim() === '' ? proposal : name.trim(),
      replaces: route?.id ?? null,
      startTime,
      wishes: preferences.wishes,
    };
    save.mutate(packRoute(editor.plan, drawn.joined, paper), {
      onSuccess: ({ id }) => {
        saved.current = true;
        void navigate({ params: { id }, search: { view: 'details' }, to: '/route/$id' });
      },
    });
  };
  return (
    <main className="grid h-dvh grid-cols-[26.25rem_minmax(0,1fr)] [@media(min-width:1800px)]:grid-cols-[32.5rem_minmax(0,1fr)]">
      <div className="flex min-h-0 flex-col border-r border-line">
        <Header back={route?.id ?? null} planner={planner} proposal={proposal} />
        <Panel planner={planner} near={editor.plan.points[0] ?? rider.home} />
        <div className="shrink-0 space-y-3 px-5 pt-3 pb-5">
          {save.error === null ? null : <Problem>{save.error.message}</Problem>}
          <Button
            className="text-[1rem]!"
            busy={save.isPending}
            disabled={!drawing.detailed || drawing.failure !== null}
            onClick={store}
          >
            Save ride
          </Button>
        </div>
      </div>
      <Canvas planner={planner} home={rider.home} />
      {blocker.status === 'blocked' ? <Leaving onStay={blocker.reset} onLeave={blocker.proceed} /> : null}
    </main>
  );
};

const SmallScreen = (): JSX.Element => (
  <Page title="Draw a ride">
    <p className="card px-5 py-4 text-pretty">
      Drawing needs more room than there is here. Open odo on a computer, or make this window wider.
    </p>
  </Page>
);

/** Where riders who know what they want draw a ride themselves. */
export const Planner = ({ id }: { readonly id: string | null }): JSX.Element => {
  const desk = useDesk();
  const { data: rider } = useQuery(riderQuery);
  const { data: route, error } = useQuery({
    ...routeQuery({ id: id ?? '', kind: 'own' }),
    enabled: id !== null,
  });
  if (!desk) {
    return <SmallScreen />;
  }
  if (error !== null) {
    return <Lost reason={error.message} />;
  }
  return rider === undefined || (id !== null && route === undefined) ? (
    <main className="grid h-dvh place-items-center p-6 text-primary">
      <Spinner />
    </main>
  ) : (
    <Studio rider={rider} route={route} />
  );
};
