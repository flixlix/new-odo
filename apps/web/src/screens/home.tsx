import type { LatLon, Place, Route, RouteProfile } from '@odo/contract';
import { orderForMoment } from '@odo/engine';
import { useIsMutating, useQueries, useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ChevronDown, MapPin, Plus } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { ComponentProps, JSX } from 'react';

import { RoundButton } from '#web/components/controls.tsx';
import { Hint } from '#web/components/hint.tsx';
import { RouteMap } from '#web/components/map.tsx';
import type { MapMarker } from '#web/components/map.tsx';
import { Sheet } from '#web/components/sheet.tsx';
import { placeParts } from '#web/lib/places.ts';
import { profilesQuery, riderQuery, suggestionQuery, useSearch } from '#web/lib/queries.ts';
import { outlined, pale } from '#web/lib/route-lines.ts';
import { loopsOf } from '#web/lib/search.ts';
import { useDesk } from '#web/lib/use-media.ts';
import { useTitle } from '#web/lib/use-title.ts';
import { useVisible } from '#web/lib/use-visible.ts';

import { CustomRide } from './custom-ride.tsx';
import { StartSheet } from './start-sheet.tsx';
import { Frame, TileBody } from './tile.tsx';

/** Milliseconds that a mouse has to rest on a ride. One that passes by should not move the map. */
const REST = 120;
const LAKE_CONSTANCE: LatLon = { lat: 47.85, lon: 9.01 };

const inOrder = (profiles: RouteProfile[]): RouteProfile[] => orderForMoment(profiles, new Date());

type StartControl = {
  readonly start: Place | null;
  readonly choose: (place: Place) => void;
};

const useStart = (home: Place | null): StartControl => {
  const [chosen, setChosen] = useState<Place | null>(null);
  return { choose: setChosen, start: chosen ?? home };
};

/** The ride in view first, then one ahead: enough for a swipe, without asking for rides nobody looks at. */
const useSuggestions = (
  profiles: readonly RouteProfile[],
  visible: number,
  start: LatLon | null,
  all: boolean,
): UseQueryResult<Route>[] => {
  const current = profiles[visible];
  const { isFetched: seen } = useQuery({
    ...suggestionQuery(current?.id ?? '', start),
    enabled: start !== null && current !== undefined,
  });
  return useQueries({
    queries: profiles.map((profile, index) => ({
      ...suggestionQuery(profile.id, start),
      enabled: start !== null && (all || index === visible || (seen && Math.abs(index - visible) <= 1)),
    })),
  });
};

type Drawing = Pick<ComponentProps<typeof RouteMap>, 'frame' | 'lines' | 'sketch'>;

/** The ride in view, or while odo searches for one, every loop that it tries. */
const useDrawing = (profile: RouteProfile | undefined, route: Route | undefined): Drawing => {
  const subject = profile?.id ?? '';
  const steps = useSearch(subject);
  const refreshing = useIsMutating({ mutationKey: ['refresh', subject] }) > 0;
  const color = profile?.color ?? '#088559';
  return useMemo(() => {
    if (route !== undefined && !refreshing) {
      return { frame: route.track, lines: outlined(route.track, color), sketch: null };
    }
    const loops = loopsOf(steps);
    const latest = loops.at(-1);
    const before = [...(route === undefined ? [] : [route]), ...loops.slice(0, -1)];
    return {
      // Only ever grows, so that the map stays calm from one loop to the next.
      frame: latest === undefined ? null : [...before, latest].flatMap(({ track }) => track),
      lines: before.map(({ track }) => pale(track, color)),
      sketch: latest === undefined ? null : { color, track: latest.track },
    };
  }, [route, refreshing, steps, color]);
};

/** Tells which ride a mouse has settled on. */
const useResting = (
  onRest: (index: number) => void,
): { readonly rest: (index: number) => void; readonly leave: () => void } => {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const leave = (): void => {
    clearTimeout(timer.current);
  };
  return {
    leave,
    rest: (index) => {
      leave();
      timer.current = setTimeout(() => {
        onRest(index);
      }, REST);
    },
  };
};

const Avatar = ({ name }: { readonly name: string }): JSX.Element => (
  <Link
    to="/you"
    viewTransition
    aria-label="Your profile"
    className="press pointer-events-auto grid size-12 shrink-0 place-items-center rounded-full bg-white text-lg font-bold text-primary shadow-float hover:bg-canvas max-lg:ml-auto"
  >
    {name.trim().charAt(0).toUpperCase()}
  </Link>
);

/** Where the ride starts, whose rides these are, and a way to plan one's own. */
const Controls = ({
  start,
  name,
  desk,
  onStart,
  onPlan,
}: {
  readonly start: Place | null;
  /** Nobody can plan before odo knows who it is. */
  readonly name: string | undefined;
  readonly desk: boolean;
  readonly onStart: () => void;
  readonly onPlan: () => void;
}): JSX.Element => (
  <>
    <div className="flex shrink-0 items-center gap-3 px-4 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] lg:px-6 lg:pt-6 lg:pb-5">
      <Hint text={start?.label ?? 'Choose where you start'}>
        <button
          type="button"
          className="press pointer-events-auto flex h-12 min-w-0 items-center gap-2 rounded-full bg-white hover:bg-canvas pr-3.5 pl-4 shadow-float"
          onClick={onStart}
        >
          <MapPin className="size-5 shrink-0 text-primary" aria-hidden />
          <span className="sr-only">Start: </span>
          <span className="truncate font-bold">
            {start === null ? 'Choose where you start' : placeParts(start.label).name}
          </span>
          <ChevronDown className="size-4.5 shrink-0 text-muted" aria-hidden />
        </button>
      </Hint>
      {desk ? (
        <button
          type="button"
          className="press pointer-events-auto ml-auto flex h-12 shrink-0 items-center gap-2 rounded-full bg-primary pr-5 pl-4 font-bold text-white shadow-float hover:bg-deep disabled:opacity-60"
          disabled={name === undefined}
          onClick={onPlan}
        >
          <Plus className="size-5" strokeWidth={2.6} aria-hidden /> <span className="sr-only">Plan a </span>
          Custom ride
        </button>
      ) : null}
      {name === undefined ? null : <Avatar name={name} />}
    </div>
    {desk ? null : (
      <div className="mt-auto flex justify-end px-4 pb-3">
        <RoundButton
          label="Plan a custom ride"
          tone="primary"
          className="pointer-events-auto size-14!"
          disabled={name === undefined}
          onClick={onPlan}
        >
          <Plus className="size-7" strokeWidth={2.4} aria-hidden />
        </RoundButton>
      </div>
    )}
  </>
);

/** Odo opens on the ride that fits the moment, and every swipe is another idea. */
export const Home = (): JSX.Element => {
  const { data: rider } = useQuery(riderQuery);
  const { start, choose } = useStart(rider?.home ?? null);
  const [sheet, setSheet] = useState<'custom' | 'start' | null>(null);
  const desk = useDesk();
  useTitle(null);
  // The order suits the moment the app was opened, and stays put while it is open.
  const { data: profiles = [] } = useQuery({ ...profilesQuery, select: inOrder });
  const { scroller, visible, setVisible } = useVisible(profiles.length, '0px', !desk);
  const { rest, leave } = useResting(setVisible);

  const suggestions = useSuggestions(profiles, visible, start, desk);
  const route = suggestions[visible]?.data;
  const drawing = useDrawing(profiles[visible], route);
  const markers = useMemo<MapMarker[]>(
    () => [
      ...(start === null ? [] : [{ ...start, key: 'start', kind: 'home' as const, label: 'Start' }]),
      ...(route?.stops ?? []).map((stop) => ({ ...stop, key: stop.label, kind: 'stop' as const })),
    ],
    [start, route],
  );
  const padding = useMemo(
    () =>
      desk ? { bottom: 60, left: 536, right: 90, top: 60 } : { bottom: 300, left: 44, right: 44, top: 96 },
    [desk],
  );

  return (
    <main className="relative h-dvh overflow-hidden">
      <h1 className="sr-only">Rides for you</h1>
      <RouteMap
        label="Map with the suggested ride"
        className="absolute! inset-0"
        {...drawing}
        markers={markers}
        center={start ?? LAKE_CONSTANCE}
        padding={padding}
        brisk
        creditsLift={desk ? 0 : 212}
      />
      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between lg:right-auto lg:w-[29.75rem]">
        <Controls
          start={start}
          name={rider?.name}
          desk={desk}
          onStart={() => {
            setSheet('start');
          }}
          onPlan={() => {
            setSheet('custom');
          }}
        />
        <section
          ref={scroller}
          aria-label="Suggested rides"
          className="no-scrollbar pointer-events-auto relative flex snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain px-5 pt-1 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] lg:min-h-0 lg:flex-1 lg:snap-none lg:flex-col lg:gap-4 lg:overflow-x-hidden lg:overflow-y-auto lg:px-6 lg:pt-1.5"
        >
          {profiles.map((profile, index) => (
            // Pointing at a ride previews it on the map, as focusing its link does.
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
            <article
              key={profile.id}
              data-index={index}
              className="w-[calc(100%-1.75rem)] max-w-[26.25rem] shrink-0 snap-center lg:w-full lg:max-w-none"
              onPointerEnter={() => {
                if (desk) {
                  rest(index);
                }
              }}
              onPointerLeave={leave}
              onFocus={() => {
                setVisible(index);
              }}
            >
              <Frame profile={profile} active={index === visible}>
                <TileBody suggestion={suggestions[index]} profile={profile} start={start} />
              </Frame>
            </article>
          ))}
        </section>
      </div>
      <StartSheet
        open={sheet === 'start'}
        near={start}
        onClose={() => {
          setSheet(null);
        }}
        onPick={(place) => {
          choose(place);
          setSheet(null);
        }}
      />
      <Sheet
        title="Plan a ride"
        open={sheet === 'custom'}
        onClose={() => {
          setSheet(null);
        }}
      >
        {rider === undefined ? null : <CustomRide rider={rider} start={start} />}
      </Sheet>
    </main>
  );
};
