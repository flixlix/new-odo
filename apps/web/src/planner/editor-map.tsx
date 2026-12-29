import 'maplibre-gl/dist/maplibre-gl.css';
import type { LatLon, TrackPoint, WindEffect } from '@odo/contract';
import { pointAt, toLatLon } from '@odo/engine';
import { colors } from '@odo/map-style';
import type { FeatureCollection } from 'geojson';
import { ArrowUp } from 'lucide-react';
import { GeoJSONSource } from 'maplibre-gl';
import type { Map as MapLibre } from 'maplibre-gl';
import { useCallback, useEffect, useMemo } from 'react';
import type { JSX, ReactNode } from 'react';

import { Hint } from '#web/components/hint.tsx';
import { useCursor, useFaded, useFrame, useLines, useMap, useRoom } from '#web/components/map-canvas.ts';
import type { MapLine } from '#web/components/map-canvas.ts';
import { Pin } from '#web/components/pin.tsx';
import { effectOf } from '#web/details/lens.ts';

import type { Spot } from './on-the-way.ts';
import { isLoop, numberOf } from './plan.ts';
import type { Plan, PlanPoint } from './plan.ts';
import { SERVICES, STOP_ICON } from './services.ts';
import { useApart } from './use-apart.ts';
import { useLineDrag } from './use-line-drag.ts';

const CREDITS =
  'Routes by <a href="https://valhalla.github.io/valhalla/">Valhalla</a>, hosted by <a href="https://www.fossgis.de/">FOSSGIS</a>. Weather by <a href="https://open-meteo.com/">Open-Meteo</a>';
const RUBBER = 'odo-rubber';
/** Pixels that names keep clear of around each mark. */
const MARK_ROOM = 26;
const PADDING = { bottom: 56, left: 72, right: 84, top: 84 };

type Stretch = readonly LatLon[];

const rubberOf = (lines: readonly Stretch[]): FeatureCollection => ({
  features: lines.map((line) => ({
    geometry: { coordinates: line.map(({ lat, lon }) => [lon, lat]), type: 'LineString' },
    properties: {},
    type: 'Feature',
  })),
  type: 'FeatureCollection',
});

/** Dashed lines for what is not routed yet. They follow the mouse without waiting for React. */
const useRubber = (
  map: MapLibre | null,
  waiting: readonly Stretch[],
): ((lines: readonly Stretch[]) => void) => {
  useEffect(() => {
    if (map !== null && map.getSource(RUBBER) === undefined) {
      map.addSource(RUBBER, { data: rubberOf([]), type: 'geojson' });
      map.addLayer(
        {
          id: RUBBER,
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': colors.primary, 'line-dasharray': [0.1, 2], 'line-width': 4 },
          source: RUBBER,
          type: 'line',
        },
        map.getLayer('odo-route') === undefined ? undefined : 'odo-route',
      );
    }
  }, [map]);
  const stretch = useCallback(
    (lines: readonly Stretch[]) => {
      const source = map?.getSource(RUBBER);
      if (source instanceof GeoJSONSource) {
        void source.setData(rubberOf(lines));
      }
    },
    [map],
  );
  useEffect(() => {
    stretch(waiting);
  }, [stretch, waiting]);
  return stretch;
};

const LOOK = {
  end: 'size-6 border-[3px] border-white bg-ink text-white',
  loose: 'size-4 border-[3px] border-ink bg-white',
  start: 'size-7 border-[3px] border-white bg-primary text-white',
  via: 'size-6 border-2 border-ink bg-white text-[0.75rem]',
} as const;

const lookOf = (index: number, { points }: Plan): keyof typeof LOOK => {
  if (index === 0) {
    return 'start';
  }
  if (index === points.length - 1) {
    return 'end';
  }
  return points[index]?.loose === true ? 'loose' : 'via';
};

const nameOfMark = (point: PlanPoint, index: number, plan: Plan): string =>
  point.label ??
  { end: 'End', loose: 'Added by odo', start: 'Start', via: `Point ${numberOf(plan, index)}` }[
    lookOf(index, plan)
  ];

const PointMark = ({
  point,
  index,
  plan,
  chosen,
}: {
  readonly point: PlanPoint;
  readonly index: number;
  readonly plan: Plan;
  readonly chosen: boolean;
}): JSX.Element => {
  const look = lookOf(index, plan);
  const Icon = point.stop === undefined ? null : STOP_ICON[point.stop];
  return (
    <span
      className={`numbers relative grid cursor-grab place-items-center rounded-full font-bold shadow-float transition-[scale] duration-150 ease-swift before:absolute before:-inset-2 before:rounded-full hover:scale-115 active:scale-105 active:cursor-grabbing motion-reduce:transition-none ${LOOK[look]} ${chosen ? 'scale-125 outline-3 outline-primary/50' : ''}`}
    >
      {Icon === null ? null : <Icon className="size-3.5" aria-hidden />}
      {Icon === null && look === 'via' ? numberOf(plan, index) : null}
    </span>
  );
};

const SpotMark = ({ spot, onAdd }: { readonly spot: Spot; readonly onAdd: () => void }): JSX.Element => {
  const { color, icon: Icon } = SERVICES[spot.service];
  return (
    <Hint
      text={spot.name}
      more={`${spot.offset < 30 ? 'On the way' : `${Math.round(spot.offset / 10) * 10} m away`}, click to add`}
    >
      <button
        type="button"
        className="press grid size-7 place-items-center rounded-full border-2 border-white text-white shadow-float"
        style={{ background: color }}
        aria-label={`Add ${spot.name} to the ride`}
        onClick={onAdd}
      >
        <Icon className="size-4" aria-hidden />
      </button>
    </Hint>
  );
};

/** Where the wind blows along the ride, and whether it helps there. */
const WindMarks = ({
  map,
  track,
  wind,
  windFrom,
}: {
  readonly map: MapLibre;
  readonly track: readonly TrackPoint[];
  readonly wind: readonly WindEffect[];
  readonly windFrom: (at: number) => number | null;
}): JSX.Element => {
  const color = { head: colors.headwind, side: colors.textMuted, tail: colors.tailwind };
  return (
    <>
      {wind
        .filter((_, index) => index % 5 === 2)
        .map(({ at, effect }) => {
          const from = windFrom(at);
          return from === null ? null : (
            <Pin key={at} map={map} place={toLatLon(pointAt(track, at))} above={1}>
              <span
                className="pointer-events-none grid size-7 place-items-center rounded-full bg-white shadow-float"
                style={{ color: color[effectOf(effect)] }}
              >
                <ArrowUp
                  className="size-4.5"
                  strokeWidth={3}
                  style={{ rotate: `${from + 180}deg` }}
                  aria-hidden
                />
              </span>
            </Pin>
          );
        })}
    </>
  );
};

export type EditorMapProps = {
  readonly plan: Plan;
  readonly lines: readonly MapLine[];
  /** Legs that are still being routed. */
  readonly waiting: readonly Stretch[];
  readonly track: readonly TrackPoint[] | null;
  /** Metres from the start to each point. */
  readonly marks: readonly number[];
  readonly center: LatLon;
  readonly frame: readonly TrackPoint[] | null;
  readonly cursor: LatLon | null;
  readonly spots: readonly Spot[];
  readonly wind: {
    readonly effects: readonly WindEffect[];
    readonly from: (at: number) => number | null;
  } | null;
  readonly chosen: number | null;
  /** What to say about the chosen point. */
  readonly menu: ReactNode;
  readonly onPoint: (at: number | null) => void;
  readonly onAdd: (place: LatLon) => void;
  readonly onInsert: (leg: number, place: LatLon) => void;
  readonly onMove: (index: number, place: LatLon) => void;
  readonly onChoose: (index: number | null) => void;
  readonly onSpot: (spot: Spot) => void;
};

const legAt = (marks: readonly number[], at: number): number => {
  const next = marks.findIndex((mark) => mark > at);
  return (next === -1 ? marks.length - 1 : next) - 1;
};

/** The map that a route is drawn on. */
export const EditorMap = (props: EditorMapProps): JSX.Element => {
  const { plan, lines, waiting, track, marks, center, frame, cursor, spots, wind, chosen, menu } = props;
  const { onPoint, onAdd, onInsert, onMove, onChoose, onSpot } = props;
  const { points } = plan;
  const { container, map } = useMap(center, true, 0, CREDITS);
  const stretch = useRubber(map, waiting);
  useLines(map, lines);
  useFaded(map, track !== null);
  useFrame(map, frame, { padding: PADDING });
  useCursor(map, cursor, null);
  const pull = (index: number, place: LatLon): void => {
    const last = points.length - 1;
    const loop = isLoop(plan) && (index === 0 || index === last);
    const beside = loop ? [points[1], points[last - 1]] : [points[index - 1], points[index + 1]];
    stretch(beside.flatMap((other) => (other === undefined ? [] : [[other, place]])));
  };
  useLineDrag(map, {
    onClick: (place) => {
      if (chosen === null) {
        onAdd(place);
      } else {
        onChoose(null);
      }
    },
    onPoint,
    onPull: (at, place) => {
      const leg = legAt(marks, at);
      const [from, to] = [points[leg], points[leg + 1]];
      stretch(from === undefined || to === undefined ? [] : [[from, place, to]]);
    },
    onPulled: (at, place) => {
      stretch(waiting);
      onInsert(legAt(marks, at), place);
    },
    track,
  });
  const apart = useApart(map, spots);
  const loop = isLoop(plan);
  const selected = chosen === null ? undefined : points[chosen];
  const pins = useMemo(() => [...points.entries()], [points]);
  const room = useMemo(
    () => [...points, ...apart].map(({ lat, lon }) => ({ lat, lon, size: MARK_ROOM })),
    [points, apart],
  );
  useRoom(map, room);
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: colors.mapLand }}>
      <section ref={container} className="size-full" aria-label="Map to draw on" />
      {map === null ? null : (
        <>
          {wind === null || track === null ? null : (
            <WindMarks map={map} track={track} wind={wind.effects} windFrom={wind.from} />
          )}
          {apart.map((spot) => (
            <Pin key={spot.key} map={map} place={spot} above={2}>
              <SpotMark
                spot={spot}
                onAdd={() => {
                  onSpot(spot);
                }}
              />
            </Pin>
          ))}
          {pins.map(([index, point]) =>
            loop && index === points.length - 1 ? null : (
              <Pin
                key={point.id}
                map={map}
                place={point}
                above={index === 0 ? 5 : 4}
                onDrag={(place) => {
                  pull(index, place);
                }}
                onDrop={(place) => {
                  onMove(index, place);
                }}
              >
                <Hint
                  text={nameOfMark(point, index, plan)}
                  more="Drag to move it, click for more"
                  side="bottom"
                >
                  <button
                    type="button"
                    aria-label={nameOfMark(point, index, plan)}
                    className="block rounded-full"
                    onClick={() => {
                      onChoose(chosen === index ? null : index);
                    }}
                  >
                    <PointMark point={point} index={index} plan={plan} chosen={chosen === index} />
                  </button>
                </Hint>
              </Pin>
            ),
          )}
          {selected === undefined ? null : (
            <Pin map={map} place={selected} above={9} lift={22}>
              {menu}
            </Pin>
          )}
        </>
      )}
    </div>
  );
};
