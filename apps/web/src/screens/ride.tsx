import { Route } from '@odo/contract';
import type { LatLon, RerouteReason } from '@odo/contract';
import { distanceBetween, pointAt, sliceTrack, toLatLon } from '@odo/engine';
import { colors } from '@odo/map-style';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { JSX } from 'react';

import { Amount } from '#web/components/amount.tsx';
import { Problem, RoundButton, Spinner } from '#web/components/controls.tsx';
import { RouteMap } from '#web/components/map.tsx';
import type { MapMarker } from '#web/components/map.tsx';
import { Sheet } from '#web/components/sheet.tsx';
import { request } from '#web/lib/api.ts';
import { formatDistance, formatDuration, toOffsetTime } from '#web/lib/format.ts';
import { rememberRoute, routeQuery } from '#web/lib/queries.ts';
import { CORE, outlined } from '#web/lib/route-lines.ts';
import { useTitle } from '#web/lib/use-title.ts';
import { useTracking } from '#web/lib/use-tracking.ts';
import type { Tracking } from '#web/lib/use-tracking.ts';

import { Feedback } from './feedback.tsx';
import { Lost } from './lost.tsx';
import { HelpSheet } from './ride-help.tsx';
import { Instruction } from './ride-instruction.tsx';
import { Notices } from './ride-notices.tsx';

/** Metres of the way ahead that stand out from the rest of it. */
const NEXT = 500;
/** Metres from home within which its mark would lie under the rider. */
const DOORSTEP = 100;

/** Keeps the screen on while riding, where the browser allows it. */
const useWakeLock = (): void => {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const hold = async (): Promise<void> => {
      if ('wakeLock' in navigator && document.visibilityState === 'visible') {
        lock = await navigator.wakeLock.request('screen').catch(() => null);
      }
    };
    const renew = (): void => {
      void hold();
    };
    renew();
    document.addEventListener('visibilitychange', renew);
    return () => {
      document.removeEventListener('visibilitychange', renew);
      void lock?.release();
    };
  }, []);
};

const Figures = ({
  tracking,
  route,
}: {
  readonly tracking: Tracking;
  readonly route: Route;
}): JSX.Element => {
  const { fix, joined } = tracking;
  // The whole ride is still to go until the rider is on it.
  const guidance = joined ? tracking.guidance : null;
  const figures: readonly (readonly [string, string])[] = [
    [formatDistance(guidance?.remaining ?? route.distance), 'to go'],
    [formatDuration(guidance?.remainingTime ?? route.duration), 'left'],
    [`${Math.round(Math.max(0, fix?.speed ?? 0) * 3.6)}`, 'km/h'],
  ];
  return (
    <dl className="flex flex-1 justify-around">
      {figures.map(([value, label]) => (
        <div key={label} className="flex flex-col-reverse items-center">
          <dt className="text-[0.8125rem] text-muted">{label}</dt>
          <dd className="text-[1.375rem] leading-tight">
            <Amount>{value}</Amount>
          </dd>
        </div>
      ))}
    </dl>
  );
};

const homeOf = (route: Route): LatLon => toLatLon(pointAt(route.track, route.distance));

const RideMap = ({
  route,
  tracking,
}: {
  readonly route: Route;
  readonly tracking: Tracking;
}): JSX.Element => {
  const { fix, guidance, joined } = tracking;
  const at = joined ? Math.round((guidance?.at ?? 0) / 25) * 25 : 0;
  const lines = useMemo(
    () => [
      { color: colors.recess, track: sliceTrack(route.track, 0, at), width: 5 },
      ...outlined(sliceTrack(route.track, at, route.distance), colors.routeLater),
      // Where a loop meets itself, only the stronger green tells which way to go.
      {
        color: colors.primary,
        track: sliceTrack(route.track, at, Math.min(route.distance, at + NEXT)),
        width: CORE,
      },
    ],
    [route, at],
  );
  const home = useMemo(() => homeOf(route), [route]);
  const atHome = fix !== null && distanceBetween(fix, home) < DOORSTEP;
  const markers = useMemo<MapMarker[]>(
    () => [
      // Home is where the ride ends. After a reroute it starts wherever the rider was.
      ...(atHome ? [] : [{ ...home, key: 'home', kind: 'home' as const, label: 'Home' }]),
      ...route.stops.map((stop) => ({ ...stop, key: stop.label, kind: 'stop' as const })),
    ],
    [route, home, atHome],
  );
  return (
    <RouteMap
      label="Navigation map"
      className="absolute! inset-0"
      lines={lines}
      markers={markers}
      frame={route.track}
      center={route.start}
      follow={fix}
      creditsLift={165}
    />
  );
};

/** Metres from the start after which home is far enough away to be worth a new route. */
const UNDER_WAY = 500;
/** Milliseconds after which a ride counts as one, even if odo never saw where it went. */
const A_WHILE = 5 * 60_000;

const Navigation = ({
  route,
  started,
  rerouted,
  rainKnown,
  onRainKnown,
}: {
  readonly route: Route;
  readonly started: number;
  readonly rerouted: boolean;
  readonly rainKnown: boolean;
  readonly onRainKnown: () => void;
}): JSX.Element => {
  const [sheet, setSheet] = useState<'done' | 'help' | null>(null);
  const [thankful, setThankful] = useState(false);
  const tracking = useTracking(route);
  const client = useQueryClient();
  const navigate = useNavigate();
  useWakeLock();
  const { fix, guidance, joined } = tracking;
  const reroute = useMutation({
    mutationFn: async (reason: RerouteReason) =>
      request('POST', `/routes/${route.id}/reroute`, Route, {
        position: { lat: fix?.lat ?? route.start.lat, lon: fix?.lon ?? route.start.lon },
        reason,
        ridden: guidance?.at ?? 0,
        time: toOffsetTime(new Date()),
      }),
    onSuccess: async (next, reason) => {
      rememberRoute(client, next);
      if (reason === 'rain' || reason === 'tired') {
        onRainKnown();
      }
      await navigate({ params: { id: next.id }, replace: true, to: '/ride/$id' });
    },
  });
  const underWay = rerouted || (joined && (guidance?.at ?? 0) > UNDER_WAY);
  const arrived = guidance?.arrived === true;
  return (
    <main className="relative h-dvh overflow-hidden">
      <h1 className="sr-only">Riding {route.name}</h1>
      <RideMap route={route} tracking={tracking} />
      <div className="absolute inset-x-0 top-0 mx-auto max-w-xl space-y-3 px-4 pt-[calc(1rem+env(safe-area-inset-top,0px))]">
        <Instruction route={route} tracking={tracking} searching={reroute.isPending} />
        <Notices
          route={route}
          tracking={tracking}
          underWay={underWay}
          busy={reroute.isPending}
          rainKnown={rainKnown}
          onRainKnown={onRainKnown}
          thankful={thankful}
          onThanked={() => {
            setThankful(false);
          }}
          onReroute={reroute.mutate}
        />
        {reroute.error === null ? null : <Problem>{reroute.error.message}</Problem>}
      </div>
      <div className="absolute inset-x-0 bottom-0 mx-auto max-w-xl px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
        <div className="mb-3 flex justify-end">
          <RoundButton
            label="Report a problem or go home"
            onClick={() => {
              setSheet('help');
            }}
          >
            <TriangleAlert className="size-6" aria-hidden />
          </RoundButton>
        </div>
        <div className="flex items-center gap-2 rounded-[1.75rem] bg-white py-3 pr-3 pl-2 shadow-float">
          <Figures tracking={tracking} route={route} />
          <button
            type="button"
            className="press h-13 rounded-full bg-ink px-6 font-bold text-white"
            onClick={() => {
              // Somebody who only had a look has nothing to say about the ride.
              if (underWay || Date.now() - started > A_WHILE) {
                setSheet('done');
              } else {
                void navigate({ params: { id: route.id }, replace: true, to: '/route/$id' });
              }
            }}
          >
            End
          </button>
        </div>
      </div>
      <HelpSheet
        open={sheet === 'help'}
        position={fix === null ? null : { lat: fix.lat, lon: fix.lon }}
        atHome={fix !== null && distanceBetween(fix, homeOf(route)) < DOORSTEP}
        onClose={() => {
          setSheet(null);
        }}
        onReroute={reroute.mutate}
        onReported={() => {
          setThankful(true);
        }}
      />
      <Sheet
        title="How was it?"
        open={sheet === 'done'}
        onClose={() => {
          setSheet(null);
        }}
      >
        <Feedback route={route} started={started} finished={arrived} />
      </Sheet>
    </main>
  );
};

export const RideScreen = ({ id }: { readonly id: string }): JSX.Element => {
  const { data: route, error } = useQuery(routeQuery({ id, kind: 'own' }));
  // These live here, above the route, so that they survive a reroute.
  const [started] = useState(() => Date.now());
  const [planned] = useState(id);
  const [rainKnown, setRainKnown] = useState(false);
  useTitle(route === undefined ? null : `Riding ${route.name}`);
  if (route === undefined) {
    return error === null ? (
      <main className="grid h-dvh place-items-center p-6 text-primary">
        <Spinner />
      </main>
    ) : (
      <Lost reason={error.message} />
    );
  }
  return (
    <Navigation
      key={route.id}
      route={route}
      started={started}
      rerouted={id !== planned}
      rainKnown={rainKnown}
      onRainKnown={() => {
        setRainKnown(true);
      }}
    />
  );
};
