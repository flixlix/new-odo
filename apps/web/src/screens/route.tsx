import type { Conditions, Route } from '@odo/contract';
import { pointAt, sliceTrack, toLatLon } from '@odo/engine';
import { colors } from '@odo/map-style';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import type { JSX } from 'react';

import { Problem, Spinner } from '#web/components/controls.tsx';
import { RouteMap } from '#web/components/map.tsx';
import type { MapLine, MapMarker } from '#web/components/map.tsx';
import { Prepare, Warnings } from '#web/details/advice.tsx';
import { Elevation } from '#web/details/elevation.tsx';
import type { Stretch } from '#web/details/elevation.tsx';
import { Stats } from '#web/details/stats.tsx';
import { RoadTypes, TerrainTypes } from '#web/details/surface.tsx';
import { Weather } from '#web/details/weather.tsx';
import { Wind } from '#web/details/wind.tsx';
import { conditionsQuery, routeQuery, useUpdateRoute } from '#web/lib/queries.ts';
import type { RouteSource } from '#web/lib/queries.ts';
import { useDesk } from '#web/lib/use-media.ts';

import { Preview } from './preview.tsx';
import { RouteBar, SaveButton } from './route-bar.tsx';
import type { View } from './route-bar.tsx';
import { RouteHeader } from './route-header.tsx';

type Focus = {
  readonly cursor: number | null;
  readonly stretch: Stretch | null;
  readonly setCursor: (at: number | null) => void;
  readonly setStretch: (stretch: Stretch | null) => void;
};

/** What the reader is looking at, so that the map can show the same thing. */
const useFocus = (): Focus => {
  const [cursor, setCursor] = useState<number | null>(null);
  const [stretch, setStretch] = useState<Stretch | null>(null);
  return { cursor, setCursor, setStretch, stretch };
};

const FocusMap = ({
  route,
  focus,
  zoomToStretch,
  className,
}: {
  readonly route: Route;
  readonly focus: Focus;
  readonly zoomToStretch: boolean;
  readonly className: string;
}): JSX.Element => {
  const { cursor, stretch } = focus;
  const part = useMemo(
    () => (stretch === null ? null : sliceTrack(route.track, stretch.from, stretch.to)),
    [route.track, stretch],
  );
  const lines = useMemo<MapLine[]>(
    () => [
      { color: colors.primary, ghost: part !== null, track: route.track },
      ...(part === null ? [] : [{ color: colors.primary, track: part }]),
    ],
    [route.track, part],
  );
  const markers = useMemo<MapMarker[]>(
    () => [
      { ...route.start, key: 'start', kind: 'start', label: 'Start' },
      ...route.stops.map((stop) => ({ ...stop, key: stop.label, kind: 'stop' as const })),
      ...(cursor === null
        ? []
        : [{ ...toLatLon(pointAt(route.track, cursor)), key: 'cursor', kind: 'cursor' as const }]),
    ],
    [route, cursor],
  );
  return (
    <RouteMap
      label={`Map of ${route.name}`}
      lines={lines}
      markers={markers}
      frame={zoomToStretch && part !== null ? part : route.track}
      center={route.start}
      className={className}
    />
  );
};

const ConditionParts = ({
  conditions,
  problem,
  onStretch,
}: {
  readonly conditions: Conditions | undefined;
  readonly problem: Error | null;
  readonly onStretch: (stretch: Stretch | null) => void;
}): JSX.Element => {
  if (conditions === undefined) {
    return (
      <div className="grid place-items-center border-t border-line py-10 text-primary">
        {problem === null ? <Spinner /> : <Problem>{problem.message}</Problem>}
      </div>
    );
  }
  return (
    <>
      <Weather conditions={conditions} />
      <Wind conditions={conditions} />
      <Prepare conditions={conditions} />
      <Warnings conditions={conditions} onStretch={onStretch} />
    </>
  );
};

type LayoutProps = {
  readonly route: Route;
  readonly source: RouteSource;
  readonly view: View;
  readonly startTime: string;
  readonly onStartTime: (time: string) => void;
};

const PhoneLayout = ({ route, source, view, startTime, onStartTime }: LayoutProps): JSX.Element => {
  const focus = useFocus();
  const { data: conditions, error } = useQuery(conditionsQuery(source, startTime));
  const content = 'min-h-0 flex-1 px-5 pt-6 pb-32';
  return (
    <main className="mx-auto flex h-dvh max-w-2xl flex-col">
      <RouteHeader route={route} source={source} startTime={startTime} onStartTime={onStartTime} />
      <FocusMap
        route={route}
        focus={focus}
        zoomToStretch={view === 'preview'}
        className="mx-3 h-[30dvh] shrink-0 rounded-3xl"
      />
      {view === 'preview' ? (
        <Preview
          route={route}
          source={source}
          conditions={conditions}
          onStretch={focus.setStretch}
          className={content}
        />
      ) : (
        <div className={`relative overflow-y-auto overscroll-contain ${content}`}>
          <Stats route={route} />
          <Elevation
            route={route}
            cursor={focus.cursor}
            onCursor={focus.setCursor}
            onStretch={focus.setStretch}
          />
          <TerrainTypes route={route} />
          <RoadTypes route={route} />
          <ConditionParts conditions={conditions} problem={error} onStretch={focus.setStretch} />
        </div>
      )}
      <RouteBar route={route} view={view} own={source.kind === 'own'} />
    </main>
  );
};

/** The planner: the ride on the left, the map with its profile in the middle, the conditions on the right. */
const DeskLayout = ({ route, source, startTime, onStartTime }: LayoutProps): JSX.Element => {
  const focus = useFocus();
  const { data: conditions, error } = useQuery(conditionsQuery(source, startTime));
  return (
    <main className="grid h-dvh grid-cols-[400px_minmax(0,1fr)_400px]">
      <div className="flex min-h-0 flex-col border-r border-line">
        <RouteHeader route={route} source={source} startTime={startTime} onStartTime={onStartTime} />
        <div className="px-6 pt-4">
          <Stats route={route} />
        </div>
        <Preview
          route={route}
          source={source}
          conditions={conditions}
          onStretch={focus.setStretch}
          className="min-h-0 flex-1 border-t border-line px-6 pt-6"
        />
      </div>
      <div className="flex min-h-0 flex-col">
        <div className="relative min-h-0 flex-1">
          <FocusMap route={route} focus={focus} zoomToStretch={false} className="absolute! inset-0" />
          {source.kind === 'own' ? (
            <div className="absolute right-5 bottom-8">
              <SaveButton route={route} />
            </div>
          ) : null}
        </div>
        <div className="relative max-h-[55%] overflow-y-auto px-6 [&>section]:border-t-0">
          <Elevation
            route={route}
            cursor={focus.cursor}
            onCursor={focus.setCursor}
            onStretch={focus.setStretch}
          />
        </div>
      </div>
      <div className="relative min-h-0 overflow-y-auto border-l border-line px-6 pb-10 [&>section:first-child]:border-t-0">
        <TerrainTypes route={route} />
        <RoadTypes route={route} />
        <ConditionParts conditions={conditions} problem={error} onStretch={focus.setStretch} />
      </div>
    </main>
  );
};

export const RouteScreen = ({
  source,
  view,
}: {
  readonly source: RouteSource;
  readonly view: View;
}): JSX.Element => {
  const desk = useDesk();
  const { data: route, error } = useQuery(routeQuery(source));
  const update = useUpdateRoute(source.id);
  const [visitorTime, setVisitorTime] = useState<string | null>(null);
  if (route === undefined) {
    return (
      <main className="grid h-dvh place-items-center p-6 text-primary">
        {error === null ? <Spinner /> : <Problem>{error.message}</Problem>}
      </main>
    );
  }
  const Layout = desk ? DeskLayout : PhoneLayout;
  return (
    <Layout
      route={route}
      source={source}
      view={view}
      startTime={visitorTime ?? route.startTime}
      onStartTime={(startTime) => {
        if (source.kind === 'own') {
          update.mutate({ startTime });
        } else {
          setVisitorTime(startTime);
        }
      }}
    />
  );
};
