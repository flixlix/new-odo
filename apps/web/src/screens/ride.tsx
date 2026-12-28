import { Conditions, Route } from '@odo/contract';
import type { HazardKind, LatLon, RerouteReason } from '@odo/contract';
import { distanceBetween, guide, pointAt, sliceTrack, toLatLon } from '@odo/engine';
import type { Guidance } from '@odo/engine';
import { colors } from '@odo/map-style';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
  CloudRain,
  Construction,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  House,
  MoveUp,
  OctagonX,
  RefreshCw,
  TriangleAlert,
  Undo2,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { JSX } from 'react';
import { z } from 'zod';

import { Amount } from '#web/components/amount.tsx';
import { Button, Problem, RoundButton, Spinner } from '#web/components/controls.tsx';
import { RouteMap } from '#web/components/map.tsx';
import type { MapMarker } from '#web/components/map.tsx';
import { Sheet } from '#web/components/sheet.tsx';
import { request } from '#web/lib/api.ts';
import { formatDistance, formatDuration, toOffsetTime } from '#web/lib/format.ts';
import { watchPosition } from '#web/lib/position.ts';
import type { Fix } from '#web/lib/position.ts';
import { rememberRoute, routeQuery } from '#web/lib/queries.ts';
import { CORE, outlined } from '#web/lib/route-lines.ts';
import { turnText } from '#web/lib/turns.ts';

import { Feedback } from './feedback.tsx';

/** Metres of the way ahead that stand out from the rest of it. */
const NEXT = 500;
/** Metres from home within which its mark would lie under the rider. */
const DOORSTEP = 100;

type Tracking = {
  readonly fix: Fix | null;
  readonly guidance: Guidance | null;
  readonly blocked: boolean;
};

const useTracking = (route: Route): Tracking => {
  const [state, setState] = useState<Tracking>({ blocked: false, fix: null, guidance: null });
  useEffect(() => {
    let at = 0;
    return watchPosition(
      (fix) => {
        const guidance = guide(route, fix, at);
        ({ at } = guidance);
        setState({ blocked: false, fix, guidance });
      },
      () => {
        setState((previous) => ({ ...previous, blocked: true }));
      },
    );
  }, [route]);
  return state;
};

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

const SYMBOL = 'size-10 shrink-0';

const turnSymbol = (guidance: Guidance | null): JSX.Element => {
  if (guidance?.offRoute === true) {
    return <RefreshCw className={SYMBOL} aria-hidden />;
  }
  const kind = guidance?.next?.kind;
  if (kind === undefined) {
    return <Flag className={SYMBOL} aria-hidden />;
  }
  if (kind === 'u_turn') {
    return <Undo2 className={SYMBOL} aria-hidden />;
  }
  if (kind.endsWith('left')) {
    return <CornerUpLeft className={SYMBOL} aria-hidden />;
  }
  return kind.endsWith('right') ? (
    <CornerUpRight className={SYMBOL} aria-hidden />
  ) : (
    <MoveUp className={SYMBOL} aria-hidden />
  );
};

const instruction = ({ fix, guidance, blocked }: Tracking): readonly [string, string] => {
  if (blocked) {
    return ['No location', 'Allow odo to use your location in the browser settings.'];
  }
  if (fix === null || guidance === null) {
    return ['Finding you', 'Go outside for a better signal.'];
  }
  if (guidance.offRoute) {
    return ['You left the route', 'Head back to the line, or let odo find a new way.'];
  }
  if (guidance.next === null) {
    return [formatDistance(guidance.nextIn), 'Follow the route to the finish'];
  }
  return [formatDistance(guidance.nextIn), turnText(guidance.next.kind, guidance.next.exit)];
};

/** Rain in the next hour of riding that the rider may not be expecting. */
const useRainAhead = (route: Route): boolean => {
  const { data = false } = useQuery({
    queryFn: async () => {
      const startTime = toOffsetTime(new Date());
      const path = `/routes/${route.id}/conditions?${new URLSearchParams({ startTime }).toString()}`;
      const { forecast } = await request('GET', path, Conditions);
      const soon = Date.now() + 75 * 60_000;
      return (forecast?.tiles ?? []).some(
        (tile) =>
          tile.type === 'hour' &&
          Date.parse(tile.time) < soon &&
          (tile.rainChance >= 60 || ['rain', 'thunderstorm'].includes(tile.sky)),
      );
    },
    queryKey: ['rain-ahead', route.id],
    refetchInterval: 10 * 60_000,
  });
  return data;
};

const HAZARDS: readonly (readonly [HazardKind, string, LucideIcon])[] = [
  ['blocked', 'The way is blocked', OctagonX],
  ['construction', 'Construction', Construction],
  ['hazard', 'Something dangerous', TriangleAlert],
];

type Reroute = (reason: RerouteReason) => void;

const HelpSheet = ({
  open,
  position,
  onClose,
  onReroute,
}: {
  readonly open: boolean;
  readonly position: LatLon | null;
  readonly onClose: () => void;
  readonly onReroute: Reroute;
}): JSX.Element => {
  const report = useMutation({
    mutationFn: async (kind: HazardKind) =>
      request('POST', '/hazards', z.null(), { ...position, kind, note: '' }),
    onSuccess: (_, kind) => {
      onClose();
      if (kind === 'blocked') {
        onReroute('blocked');
      }
    },
  });
  return (
    <Sheet title="What’s wrong?" open={open} onClose={onClose}>
      <div className="space-y-3">
        <Button
          onClick={() => {
            onClose();
            onReroute('tired');
          }}
        >
          <House className="size-5" aria-hidden /> Take me home
        </Button>
        <p className="pt-2 text-[0.9375rem] text-muted">Or tell other riders what is here:</p>
        {HAZARDS.map(([kind, label, Icon]) => (
          <Button
            key={kind}
            tone="quiet"
            className="justify-start!"
            disabled={position === null || report.isPending}
            onClick={() => {
              report.mutate(kind);
            }}
          >
            <Icon className="size-5" aria-hidden /> {label}
          </Button>
        ))}
        {report.error === null ? null : <Problem>{report.error.message}</Problem>}
      </div>
    </Sheet>
  );
};

const Banner = ({
  text,
  action,
  busy,
  icon: Icon,
  onAction,
  onDismiss,
}: {
  readonly text: string;
  readonly action: string;
  readonly busy: boolean;
  readonly icon: LucideIcon;
  readonly onAction: () => void;
  readonly onDismiss: (() => void) | null;
}): JSX.Element => (
  <div role="alert" className="flex items-center gap-3 rounded-3xl bg-white py-2.5 pr-2.5 pl-4 shadow-float">
    <Icon className="size-6 shrink-0 text-primary" aria-hidden />
    <p className="min-w-0 flex-1 leading-tight">{text}</p>
    <button
      type="button"
      className="press flex h-11 items-center gap-2 rounded-full bg-primary px-4 font-bold text-white disabled:opacity-60"
      disabled={busy}
      onClick={onAction}
    >
      {busy ? <Spinner /> : null} {action}
    </button>
    {onDismiss === null ? null : (
      <button
        type="button"
        aria-label="Keep riding"
        className="press grid size-11 place-items-center rounded-full"
        onClick={onDismiss}
      >
        <X className="size-5" aria-hidden />
      </button>
    )}
  </div>
);

const Figures = ({
  tracking,
  route,
}: {
  readonly tracking: Tracking;
  readonly route: Route;
}): JSX.Element => {
  const { fix, guidance } = tracking;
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

const RideMap = ({
  route,
  tracking,
}: {
  readonly route: Route;
  readonly tracking: Tracking;
}): JSX.Element => {
  const { fix, guidance } = tracking;
  const at = Math.round((guidance?.at ?? 0) / 25) * 25;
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
  const home = useMemo(() => toLatLon(pointAt(route.track, route.distance)), [route]);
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

const Navigation = ({ route, started }: { readonly route: Route; readonly started: number }): JSX.Element => {
  const [sheet, setSheet] = useState<'done' | 'help' | null>(null);
  const [rainSeen, setRainSeen] = useState(false);
  const tracking = useTracking(route);
  const rain = useRainAhead(route);
  const client = useQueryClient();
  const navigate = useNavigate();
  useWakeLock();
  const { fix, guidance } = tracking;
  const reroute = useMutation({
    mutationFn: async (reason: RerouteReason) =>
      request('POST', `/routes/${route.id}/reroute`, Route, {
        position: { lat: fix?.lat ?? route.start.lat, lon: fix?.lon ?? route.start.lon },
        reason,
        ridden: guidance?.at ?? 0,
        time: toOffsetTime(new Date()),
      }),
    onSuccess: async (next) => {
      rememberRoute(client, next);
      await navigate({ params: { id: next.id }, replace: true, to: '/ride/$id' });
    },
  });
  const [title, text] = instruction(tracking);
  const arrived = guidance?.arrived === true;
  const change = (reason: RerouteReason): void => {
    reroute.mutate(reason);
  };
  return (
    <main className="relative h-dvh overflow-hidden">
      <h1 className="sr-only">Riding {route.name}</h1>
      <RideMap route={route} tracking={tracking} />
      <div className="absolute inset-x-0 top-0 mx-auto max-w-xl space-y-3 px-4 pt-[calc(1rem+env(safe-area-inset-top,0px))]">
        <div
          className="flex items-center gap-4 rounded-3xl bg-primary px-5 py-4 text-white shadow-float"
          aria-live="polite"
        >
          {turnSymbol(guidance)}
          <p className="min-w-0">
            <span className="numbers block text-[2rem] leading-none font-bold tracking-[-0.02em]">
              {arrived ? 'You made it' : title}
            </span>
            <span className="mt-1.5 block text-[1.0625rem] leading-tight">
              {arrived ? 'That was a good one.' : text}
            </span>
          </p>
        </div>
        {guidance?.offRoute === true ? (
          <Banner
            icon={RefreshCw}
            text="Find a way back to your ride?"
            action="Reroute"
            busy={reroute.isPending}
            onDismiss={null}
            onAction={() => {
              change('off_route');
            }}
          />
        ) : null}
        {rain && !rainSeen && guidance?.offRoute !== true ? (
          <Banner
            icon={CloudRain}
            text="Rain within the hour."
            action="Head home"
            busy={reroute.isPending}
            onDismiss={() => {
              setRainSeen(true);
            }}
            onAction={() => {
              setRainSeen(true);
              change('rain');
            }}
          />
        ) : null}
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
              setSheet('done');
            }}
          >
            End
          </button>
        </div>
      </div>
      <HelpSheet
        open={sheet === 'help'}
        position={fix === null ? null : { lat: fix.lat, lon: fix.lon }}
        onClose={() => {
          setSheet(null);
        }}
        onReroute={change}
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
  // Lives here, above the route, so that it survives a reroute.
  const [started] = useState(() => Date.now());
  if (route === undefined) {
    return (
      <main className="grid h-dvh place-items-center p-6 text-primary">
        {error === null ? <Spinner /> : <Problem>{error.message}</Problem>}
      </main>
    );
  }
  return <Navigation key={route.id} route={route} started={started} />;
};
