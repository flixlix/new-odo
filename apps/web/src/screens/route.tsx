import type { Climb, Conditions, Route, WindEffect } from '@odo/contract';
import { pointAt, sliceTrack, toLatLon } from '@odo/engine';
import { colors } from '@odo/map-style';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import type { JSX } from 'react';

import { Problem, Spinner } from '#web/components/controls.tsx';
import { RouteMap } from '#web/components/map.tsx';
import type { MapLine, MapMarker } from '#web/components/map.tsx';
import { Prepare, Warnings } from '#web/details/advice.tsx';
import { KIND_COLOR } from '#web/details/look.ts';
import type { Kind } from '#web/details/look.ts';
import { RideGraph } from '#web/details/ride-graph.tsx';
import { Stats } from '#web/details/stats.tsx';
import { RoadTypes, TerrainTypes } from '#web/details/surface.tsx';
import { Weather } from '#web/details/weather.tsx';
import { Wind } from '#web/details/wind.tsx';
import type { Stretch } from '#web/lib/along.ts';
import { conditionsQuery, routeQuery, useUpdateRoute } from '#web/lib/queries.ts';
import type { RouteSource } from '#web/lib/queries.ts';
import { useDesk } from '#web/lib/use-media.ts';

import { Preview, PreviewList } from './preview.tsx';
import { RouteBar, SaveButton } from './route-bar.tsx';
import type { View } from './route-bar.tsx';
import { RouteHeader } from './route-header.tsx';

const NO_WIND: readonly WindEffect[] = [];

type Focus = {
  readonly cursor: number | null;
  readonly stretch: Stretch | null;
  readonly climb: Climb | undefined;
  readonly picked: Kind | null;
  readonly setCursor: (at: number | null) => void;
  readonly setStretch: (stretch: Stretch | null) => void;
  readonly setClimb: (climb: Climb | null) => void;
  readonly setPicked: (kind: Kind | null) => void;
};

/** What the reader is looking at, so that the graph and the map show the same thing. */
const useFocus = (): Focus => {
  const [cursor, setCursor] = useState<number | null>(null);
  const [stretch, setStretch] = useState<Stretch | null>(null);
  const [climb, setClimb] = useState<Climb | null>(null);
  const [picked, setPicked] = useState<Kind | null>(null);
  return {
    climb: climb ?? undefined,
    cursor,
    picked,
    setClimb: (next) => {
      setClimb(next);
      setStretch(next === null ? null : { from: next.from, to: next.to });
      setPicked(null);
      setCursor(null);
    },
    setCursor,
    setPicked: (next) => {
      setPicked(next);
      setClimb(null);
      setStretch(null);
    },
    setStretch,
    stretch,
  };
};

const usePickedLines = (route: Route, picked: Kind | null): MapLine[] =>
  useMemo(
    () =>
      picked === null
        ? []
        : [...route.terrain, ...route.roads]
            .filter(({ kind }) => kind === picked)
            .map(({ from, to }) => ({
              color: KIND_COLOR[picked],
              track: sliceTrack(route.track, from, to),
            })),
    [route, picked],
  );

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
  const { cursor, stretch, picked } = focus;
  const part = useMemo(
    () => (stretch === null ? null : sliceTrack(route.track, stretch.from, stretch.to)),
    [route.track, stretch],
  );
  const parts = usePickedLines(route, picked);
  const lines = useMemo<MapLine[]>(
    () => [
      { color: colors.primary, ghost: part !== null || parts.length > 0, track: route.track },
      ...(part === null ? parts : [{ color: colors.primary, track: part }]),
    ],
    [route.track, part, parts],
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

const Graph = ({
  route,
  focus,
  conditions,
  startTime,
}: {
  readonly route: Route;
  readonly focus: Focus;
  readonly conditions: Conditions | undefined;
  readonly startTime: string;
}): JSX.Element => (
  <RideGraph
    route={route}
    wind={conditions?.forecast?.windEffect ?? NO_WIND}
    startTime={startTime}
    cursor={focus.cursor}
    onCursor={focus.setCursor}
    climb={focus.climb}
    onClimb={focus.setClimb}
    picked={focus.picked}
  />
);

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

const PhoneDetails = ({ route, source, startTime }: LayoutProps): JSX.Element => {
  const focus = useFocus();
  const { data: conditions, error } = useQuery(conditionsQuery(source, startTime));
  return (
    <>
      <FocusMap route={route} focus={focus} zoomToStretch className="mx-3 h-[30dvh] shrink-0 rounded-3xl" />
      <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-6 pb-32">
        <Stats route={route} />
        <Graph route={route} focus={focus} conditions={conditions} startTime={startTime} />
        <TerrainTypes route={route} picked={focus.picked} onPick={focus.setPicked} />
        <RoadTypes route={route} picked={focus.picked} onPick={focus.setPicked} />
        <ConditionParts conditions={conditions} problem={error} onStretch={focus.setStretch} />
      </div>
    </>
  );
};

const PhonePreview = ({ route, source, startTime }: LayoutProps): JSX.Element => {
  const focus = useFocus();
  const { data: conditions } = useQuery(conditionsQuery(source, startTime));
  return (
    <>
      <FocusMap
        route={route}
        focus={{ ...focus, cursor: focus.cursor ?? 0 }}
        zoomToStretch
        className="mx-3 min-h-0 flex-1 rounded-3xl"
      />
      <Preview
        route={route}
        source={source}
        conditions={conditions}
        startTime={startTime}
        cursor={focus.cursor}
        onCursor={focus.setCursor}
        onStretch={focus.setStretch}
      />
    </>
  );
};

const PhoneLayout = (props: LayoutProps): JSX.Element => {
  const { route, source, view, startTime, onStartTime } = props;
  return (
    <main className="mx-auto flex h-dvh max-w-2xl flex-col">
      <RouteHeader route={route} source={source} startTime={startTime} onStartTime={onStartTime} />
      {view === 'preview' ? <PhonePreview {...props} /> : <PhoneDetails {...props} />}
      <RouteBar route={route} view={view} own={source.kind === 'own'} />
    </main>
  );
};

/** The planner: the ride on the left, the map with its graph in the middle, the conditions on the right. */
const DeskLayout = ({ route, source, startTime, onStartTime }: LayoutProps): JSX.Element => {
  const focus = useFocus();
  const { data: conditions, error } = useQuery(conditionsQuery(source, startTime));
  return (
    <main className="grid h-dvh grid-cols-[400px_minmax(0,1fr)_360px]">
      <div className="flex min-h-0 flex-col border-r border-line">
        <RouteHeader route={route} source={source} startTime={startTime} onStartTime={onStartTime} />
        <div className="px-6 pt-4">
          <Stats route={route} />
        </div>
        <PreviewList
          route={route}
          source={source}
          conditions={conditions}
          startTime={startTime}
          cursor={focus.cursor}
          onCursor={focus.setCursor}
          className="min-h-0 flex-1 border-t border-line px-6 pt-6"
        />
      </div>
      <div className="flex min-h-0 flex-col">
        <div className="relative min-h-0 flex-1">
          <FocusMap route={route} focus={focus} zoomToStretch className="absolute! inset-0" />
          {source.kind === 'own' ? (
            <div className="absolute right-5 bottom-8">
              <SaveButton route={route} />
            </div>
          ) : null}
        </div>
        <div className="relative max-h-[62%] shrink-0 overflow-y-auto px-6 [&>section]:border-t-0">
          <Graph route={route} focus={focus} conditions={conditions} startTime={startTime} />
        </div>
      </div>
      <div className="relative min-h-0 overflow-y-auto border-l border-line px-6 pb-10 [&>section:first-child]:border-t-0">
        <TerrainTypes route={route} picked={focus.picked} onPick={focus.setPicked} />
        <RoadTypes route={route} picked={focus.picked} onPick={focus.setPicked} />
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
