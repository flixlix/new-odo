import type { RideLight, Route, WindEffect } from '@odo/contract';
import { pointAt, sampleElevation, sliceTrack, toLatLon } from '@odo/engine';
import { colors } from '@odo/map-style';
import { Maximize2, Pause, Play } from 'lucide-react';
import { useMemo } from 'react';
import type { JSX, ReactNode } from 'react';

import { RouteMap } from '#web/components/map.tsx';
import type { MapMarker } from '#web/components/map.tsx';
import { outsideOf } from '#web/lib/along.ts';
import { highlighted, painted } from '#web/lib/route-lines.ts';

import { topicsOf } from './lens.ts';
import type { Paint, Topics } from './lens.ts';
import type { Area } from './profile-chart.tsx';
import { Readout } from './readout.tsx';
import { RideGraph } from './ride-graph.tsx';
import { NOTABLE } from './tops.ts';
import type { Focus } from './use-focus.ts';

/** Pixels between the route and the middle of a climb's number, which must not hide how steep it is. */
const BESIDE = 20;
/** Room for the map credits below a phone's little map. */
const PHONE_PADDING = { bottom: 44, left: 36, right: 36, top: 30 };
const usePicked = (route: Route, topics: Topics, focus: Focus): readonly Paint[] => {
  const { lens, kind, climb, stretch } = focus;
  // What is a speck on the whole ride can be what someone is looking for.
  const close = kind !== null || stretch !== null;
  return useMemo(() => {
    const only = climb === null ? undefined : route.climbs[climb];
    return topics[lens][close ? 'exact' : 'paints'].filter(
      (paint) =>
        (kind === null || paint.kind === kind) &&
        (only === undefined || (paint.from >= only.from - 1 && paint.to <= only.to + 1)),
    );
  }, [route, topics, lens, kind, climb, close]);
};

const useMarkers = (route: Route, focus: Focus, preview: boolean): MapMarker[] => {
  const { lens, climb: chosen } = focus;
  return useMemo(
    () => [
      { ...route.start, key: 'start', kind: 'start', label: 'Start' },
      ...route.stops.map((stop) => ({ ...stop, key: stop.label, kind: 'stop' as const })),
      // The longest way up first, because where two numbers collide on the map, the first one stays.
      ...[...route.climbs.entries()]
        .toSorted(([, a], [, b]) => b.ascent - a.ascent)
        .flatMap(([index, climb]) => {
          const shown = chosen === null ? climb.ascent >= NOTABLE : chosen === index;
          if (!shown || lens !== 'climbs' || preview) {
            return [];
          }
          const { position, x, y } = outsideOf(route.track, climb);
          return [
            {
              ...position,
              key: `climb-${index}`,
              kind: 'climb' as const,
              label: String(index + 1),
              offset: [x * BESIDE, y * BESIDE] satisfies [number, number],
            },
          ];
        }),
    ],
    [route, lens, chosen, preview],
  );
};

const PlayButton = ({
  playing,
  onToggle,
}: {
  readonly playing: boolean;
  readonly onToggle: () => void;
}): JSX.Element => (
  <button
    type="button"
    aria-label={playing ? 'Pause' : 'Ride through'}
    className="press relative grid size-9 shrink-0 before:absolute before:-inset-1 place-items-center rounded-full bg-primary text-white hover:bg-deep"
    onClick={onToggle}
  >
    {playing ? (
      <Pause className="size-5 fill-current" aria-hidden />
    ) : (
      <Play className="size-5 translate-x-px fill-current" aria-hidden />
    )}
  </button>
);

type RideCardProps = {
  readonly route: Route;
  readonly wind: readonly WindEffect[];
  readonly light: RideLight | null;
  readonly startTime: string;
  readonly focus: Focus;
  readonly preview: boolean;
  readonly playing: boolean;
  /** Whether the map should ride along with the dot. */
  readonly chase: boolean;
  readonly onPlay: () => void;
  readonly onStop: () => void;
  /** Goes in front of the readout. */
  readonly switcher?: ReactNode;
  readonly desk: boolean;
  readonly className: string;
  readonly mapClass: string;
};

/** The map and the heights as one picture: one topic, the same colours, one dot on both. */
export const RideCard = ({
  route,
  wind,
  light,
  startTime,
  focus,
  preview,
  playing,
  chase,
  onPlay,
  onStop,
  switcher,
  desk,
  className,
  mapClass,
}: RideCardProps): JSX.Element => {
  const { track, distance } = route;
  const { cursor, stretch, point, reset } = focus;
  const samples = useMemo(() => sampleElevation(track, Math.max(50, distance / 600)), [track, distance]);
  const topics = useMemo(() => topicsOf(route, wind, light), [route, wind, light]);
  const paints = usePicked(route, topics, focus);
  const markers = useMarkers(route, focus, preview);
  const section = preview ? route.sections[focus.section] : undefined;
  const lines = useMemo(
    () => (section === undefined ? painted(track, paints) : highlighted(track, section)),
    [track, paints, section],
  );
  const areas = useMemo<readonly Area[]>(
    () => (section === undefined ? paints : [{ color: colors.primary, from: section.from, to: section.to }]),
    [paints, section],
  );
  const part = section ?? stretch;
  const frame = useMemo(() => (part === null ? track : sliceTrack(track, part.from, part.to)), [track, part]);
  const whole = useMemo(() => ({ from: 0, to: distance }), [distance]);
  const dot = useMemo(() => (cursor === null ? null : toLatLon(pointAt(track, cursor))), [track, cursor]);
  const readout = (
    <Readout
      route={route}
      samples={samples}
      wind={wind}
      light={light}
      topics={topics}
      startTime={startTime}
      focus={focus}
      preview={preview}
      full={desk}
    />
  );
  return (
    <section aria-label="Map and heights" className={`flex flex-col ${className}`}>
      <div className={`relative ${mapClass}`}>
        <RouteMap
          label={`Map of ${route.name}`}
          lines={lines}
          markers={markers}
          frame={frame}
          center={route.start}
          cursor={dot}
          chase={chase}
          track={track}
          {...(playing ? {} : { onPoint: point })}
          faded={!preview}
          {...(desk ? {} : { padding: PHONE_PADDING })}
          className="absolute! inset-0"
        />
        {stretch === null || preview ? null : (
          <button
            type="button"
            className="press absolute top-3 left-3 flex h-9 items-center gap-2 rounded-full bg-white px-3.5 text-[0.875rem] font-bold shadow-float before:absolute before:-inset-1.5"
            onClick={reset}
          >
            <Maximize2 className="size-4" aria-hidden /> Whole ride
          </button>
        )}
      </div>
      <div className={`shrink-0 space-y-2 ${desk ? 'px-6 pt-3.5 pb-3' : 'px-3.5 pt-2.5 pb-2.5'}`}>
        <div className={`flex items-center ${desk ? 'gap-5' : 'gap-3'}`}>
          {preview || desk ? <PlayButton playing={playing} onToggle={playing ? onStop : onPlay} /> : null}
          {switcher}
          {readout}
        </div>
        <RideGraph
          samples={samples}
          shown={preview ? whole : (stretch ?? whole)}
          lens={preview ? null : focus.lens}
          areas={areas}
          climbs={route.climbs}
          wind={wind}
          wide={desk}
          cursor={cursor}
          playing={playing}
          onCursor={point}
          onTouch={onStop}
          className={desk ? 'h-28 [@media(min-width:1800px)]:h-52' : 'h-16'}
        />
      </div>
    </section>
  );
};
