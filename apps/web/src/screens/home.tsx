import type { LatLon, Place, Route, RouteProfile } from '@odo/contract';
import { orderForMoment } from '@odo/engine';
import { useQueries, useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { LocateFixed, Plus, UserRound } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { JSX } from 'react';

import { RoundButton } from '#web/components/controls.tsx';
import { RouteMap } from '#web/components/map.tsx';
import type { MapMarker } from '#web/components/map.tsx';
import { Sheet } from '#web/components/sheet.tsx';
import { profilesQuery, riderQuery, suggestionQuery } from '#web/lib/queries.ts';
import { outlined } from '#web/lib/route-lines.ts';
import { useDesk } from '#web/lib/use-media.ts';
import { useVisible } from '#web/lib/use-visible.ts';

import { CustomRide } from './custom-ride.tsx';
import { StartSheet } from './start-sheet.tsx';
import { Frame, TileBody } from './tile.tsx';

/** Milliseconds that a mouse has to rest on a ride. One that passes by should not move the map. */
const REST = 120;
const LAKE_CONSTANCE: LatLon = { lat: 47.85, lon: 9.01 };

const inOrder = (profiles: RouteProfile[]): RouteProfile[] => {
  const now = new Date();
  return orderForMoment(profiles, now.getDay(), now.getHours());
};

type StartControl = {
  readonly start: LatLon | null;
  readonly isHome: boolean;
  readonly choose: (place: Place) => void;
};

const useStart = (home: Place | null): StartControl => {
  const [chosen, setChosen] = useState<Place | null>(null);
  return { choose: setChosen, isHome: chosen === null && home !== null, start: chosen ?? home };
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

/** Odo opens on the ride that fits the moment, and every swipe is another idea. */
export const Home = (): JSX.Element => {
  const { data: rider } = useQuery(riderQuery);
  const { start, isHome, choose } = useStart(rider?.home ?? null);
  const [sheet, setSheet] = useState<'custom' | 'start' | null>(null);
  const desk = useDesk();
  // The order suits the moment the app was opened, and stays put while it is open.
  const { data: profiles = [] } = useQuery({ ...profilesQuery, select: inOrder });
  const { scroller, visible, setVisible } = useVisible(profiles.length, '0px', !desk);
  const { rest, leave } = useResting(setVisible);

  const suggestions = useSuggestions(profiles, visible, start, desk);
  const route = suggestions[visible]?.data;
  const color = profiles[visible]?.color ?? '#088559';
  const lines = useMemo(() => (route === undefined ? [] : outlined(route.track, color)), [route, color]);
  const markers = useMemo<MapMarker[]>(
    () => [
      ...(start === null ? [] : [{ ...start, key: 'start', kind: 'home' as const, label: 'Start' }]),
      ...(route?.stops ?? []).map((stop) => ({ ...stop, key: stop.label, kind: 'stop' as const })),
    ],
    [start, route],
  );
  const padding = useMemo(
    () =>
      desk ? { bottom: 60, left: 460, right: 60, top: 60 } : { bottom: 330, left: 40, right: 40, top: 90 },
    [desk],
  );

  return (
    <main className="relative h-dvh overflow-hidden">
      <h1 className="sr-only">Rides for you</h1>
      <RouteMap
        label="Map with the suggested ride"
        className="absolute! inset-0"
        lines={lines}
        markers={markers}
        frame={route?.track ?? null}
        center={start ?? LAKE_CONSTANCE}
        padding={padding}
        brisk
        creditsLift={desk ? 0 : 265}
      />
      <Link
        to="/you"
        aria-label="Your profile"
        className="press absolute top-[calc(16px+env(safe-area-inset-top,0px))] right-4 grid size-12 place-items-center rounded-full bg-white shadow-float"
      >
        <UserRound className="size-6" aria-hidden />
      </Link>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 lg:inset-y-0 lg:right-auto lg:flex lg:w-[430px] lg:flex-col">
        <div className="pointer-events-auto flex justify-end gap-3 px-4 pb-3 lg:justify-start lg:py-5 lg:pl-6">
          <RoundButton
            label={isHome ? 'Start somewhere else' : 'Choose where you start'}
            onClick={() => {
              setSheet('start');
            }}
          >
            <LocateFixed className="size-6" aria-hidden />
          </RoundButton>
          <RoundButton
            label="Plan a custom ride"
            tone="primary"
            disabled={rider === undefined}
            onClick={() => {
              setSheet('custom');
            }}
          >
            <Plus className="size-6.5" strokeWidth={2.4} aria-hidden />
          </RoundButton>
        </div>
        <section
          ref={scroller}
          aria-label="Suggested rides"
          className="no-scrollbar pointer-events-auto relative flex snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain px-5 pb-[calc(20px+env(safe-area-inset-bottom,0px))] lg:min-h-0 lg:flex-1 lg:snap-none lg:flex-col lg:gap-4 lg:overflow-x-hidden lg:overflow-y-auto lg:px-6"
        >
          {profiles.map((profile, index) => (
            // Pointing at a ride previews it on the map, as focusing its link does.
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
            <article
              key={profile.id}
              data-index={index}
              className="w-[calc(100%-28px)] max-w-[420px] shrink-0 snap-center lg:w-full"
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
