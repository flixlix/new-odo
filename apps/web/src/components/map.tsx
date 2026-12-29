import 'maplibre-gl/dist/maplibre-gl.css';
import type { LatLon, TrackPoint } from '@odo/contract';
import { nearestOnTrack, pointAt, toLatLon } from '@odo/engine';
import { colors } from '@odo/map-style';
import { House } from 'lucide-react';
import { Marker } from 'maplibre-gl';
import type { Map as MapLibre, MapMouseEvent } from 'maplibre-gl';
import { useEffect, useMemo, useRef } from 'react';
import type { JSX } from 'react';

import { enlarged } from '#web/lib/enlarged.ts';
import { calm } from '#web/lib/motion.ts';

import { Hint } from './hint.tsx';
import { useCursor, useFaded, useFrame, useLines, useMap, useRoom } from './map-canvas.ts';
import type { MapLine, Padding, Room } from './map-canvas.ts';
import { Pin } from './pin.tsx';
import { useSketch } from './sketch.ts';
import type { Sketch } from './sketch.ts';

export type MapMarker = LatLon & {
  readonly key: string;
  readonly kind: 'climb' | 'home' | 'start' | 'stop';
  readonly label: string;
  /** Pixels to the right and down from its place. */
  readonly offset?: [number, number];
};

type RouteMapProps = {
  readonly label: string;
  readonly lines: readonly MapLine[];
  readonly markers: readonly MapMarker[];
  /** A loop that is only being tried. The map draws it as if with a pen. */
  readonly sketch?: Sketch | null;
  /** The part of the world to show. The camera moves there whenever this changes. */
  readonly frame: readonly TrackPoint[] | null;
  readonly center: LatLon;
  readonly padding?: Padding;
  /** Gets to the next frame sooner, for maps that change often. */
  readonly brisk?: boolean;
  readonly interactive?: boolean;
  /** Where the rider is. The map draws them, and stays with them. */
  readonly follow?: LatLon | null;
  /** The point being looked at. */
  readonly cursor?: LatLon | null;
  /** Keeps the cursor in the middle, closer than the whole of `track`, while it moves by itself. */
  readonly chase?: boolean;
  /** The way that a mouse can point at. */
  readonly track?: readonly TrackPoint[];
  /** Metres along `track` under the mouse, or `null` once it is somewhere else. */
  readonly onPoint?: (at: number | null) => void;
  /** Steps the map back behind a route that carries information. */
  readonly faded?: boolean;
  /** Pixels to lift the map credits by, where something covers the bottom of the map. */
  readonly creditsLift?: number;
  readonly className?: string;
};

const NO_PADDING: Padding = { bottom: 36, left: 36, right: 36, top: 36 };
/** Milliseconds between two positions of the rider, within reason. */
const STRIDE = { max: 1200, min: 250 };
const evenly = (share: number): number => share;
/** Pixels between the mouse and the route within which it counts as pointed at. */
const REACH = 16;
/** Pixels between the middles of two marks below which one hides the other. */
const CLEAR = 19;

const MARK: Readonly<Record<Exclude<MapMarker['kind'], 'climb'>, string>> = {
  home: 'grid size-9 place-items-center rounded-full bg-ink text-white shadow-float',
  start: 'block size-4 rounded-full border-[3px] border-white bg-ink shadow-float',
  stop: 'block size-5 rounded-full border-4 border-white bg-primary shadow-float',
};
const CLIMB =
  'numbers font-bold grid size-[1.125rem] place-items-center rounded-full bg-ink text-[0.6875rem] leading-none text-white';
const RIDER = 'size-6 rounded-full border-4 border-white bg-[#2f7cf6] shadow-float';

const createMarker = (className: string, text = '', [x, y] = [0, 0]): Marker => {
  const element = document.createElement('div');
  element.className = className;
  element.textContent = text;
  return new Marker({ element, offset: [x * enlarged(), y * enlarged()] });
};

/** Leaves out the numbers of climbs that would lie on another mark. Those that come first stay. */
const declutter = (map: MapLibre, climbs: readonly Marker[], marks: readonly LatLon[]): void => {
  const placed = marks.map((mark) => map.project(mark));
  for (const climb of climbs) {
    const place = map.project(climb.getLngLat()).add(climb.getOffset());
    const free = placed.every((other) => other.dist(place) >= CLEAR * enlarged());
    climb.getElement().style.visibility = free ? '' : 'hidden';
    if (free) {
      placed.push(place);
    }
  }
};

/** The numbers of the climbs, where there is room for them. */
const useClimbs = (map: MapLibre | null, markers: readonly MapMarker[]): void => {
  useEffect(() => {
    if (map === null) {
      return;
    }
    const climbs = markers
      .filter(({ kind }) => kind === 'climb')
      .map((marker) => createMarker(CLIMB, marker.label, marker.offset).setLngLat(marker).addTo(map));
    const marks = markers.filter(({ kind }) => kind !== 'climb');
    const tidy = (): void => {
      declutter(map, climbs, marks);
    };
    tidy();
    map.on('move', tidy);
    return () => {
      map.off('move', tidy);
      for (const climb of climbs) {
        climb.remove();
      }
    };
  }, [map, markers]);
};

/** Numbers of climbs come and go, and sit beside the route, so names need not avoid them. */
const ROOM = { home: 38, start: 18, stop: 22 } as const;

const roomOf = (markers: readonly MapMarker[]): Room[] =>
  markers.flatMap(({ kind, lat, lon }) => (kind === 'climb' ? [] : [{ lat, lon, size: ROOM[kind] }]));

const Mark = ({ kind, label }: { readonly kind: keyof typeof MARK; readonly label: string }): JSX.Element => (
  <Hint text={label}>
    <span className={MARK[kind]}>
      <span className="sr-only">{label}</span>
      {kind === 'home' ? <House className="size-4.5" strokeWidth={2.2} aria-hidden /> : null}
    </span>
  </Hint>
);

/** The rider and the map move as one, at an even pace, for as long as it takes until the next position. */
const useRider = (map: MapLibre | null, follow: LatLon | null): void => {
  const rider = useRef<Marker>(null);
  const seen = useRef(0);
  useEffect(() => {
    if (map === null || follow === null) {
      rider.current?.remove();
      rider.current = null;
      return;
    }
    const zoom = Math.max(map.getZoom(), 15.5);
    const now = performance.now();
    const since = now - seen.current;
    seen.current = now;
    const dot = rider.current;
    if (dot === null) {
      rider.current = createMarker(RIDER).setLngLat(follow).addTo(map);
      map.easeTo({ center: follow, duration: calm() ? 0 : 600, zoom });
      return;
    }
    const duration = calm() ? 0 : Math.max(STRIDE.min, Math.min(STRIDE.max, since));
    map.easeTo({ center: follow, duration, easing: evenly, zoom });
    const from = dot.getLngLat();
    let frame = 0;
    const step = (): void => {
      const share = duration === 0 ? 1 : Math.min(1, (performance.now() - now) / duration);
      dot.setLngLat([from.lng + (follow.lon - from.lng) * share, from.lat + (follow.lat - from.lat) * share]);
      if (share < 1) {
        frame = requestAnimationFrame(step);
      }
    };
    step();
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [map, follow]);
};

/** Tells where along the way the mouse is. Fingers have the graph for that. */
const usePointing = (
  map: MapLibre | null,
  track: readonly TrackPoint[] | undefined,
  onPoint: ((at: number | null) => void) | undefined,
): void => {
  useEffect(() => {
    if (map === null || track === undefined || onPoint === undefined) {
      return;
    }
    let pointed = false;
    const leave = (): void => {
      if (pointed) {
        pointed = false;
        onPoint(null);
      }
    };
    const move = ({ lngLat, point }: MapMouseEvent): void => {
      const { at } = nearestOnTrack(track, { lat: lngLat.lat, lon: lngLat.lng });
      if (map.project(toLatLon(pointAt(track, at))).dist(point) > REACH) {
        leave();
        return;
      }
      pointed = true;
      onPoint(at);
    };
    map.on('mousemove', move);
    map.on('mouseout', leave);
    return () => {
      map.off('mousemove', move);
      map.off('mouseout', leave);
    };
  }, [map, track, onPoint]);
};

export const RouteMap = ({
  label,
  lines,
  markers,
  sketch = null,
  frame,
  center,
  padding = NO_PADDING,
  brisk = false,
  interactive = true,
  follow = null,
  cursor = null,
  chase = false,
  track,
  onPoint,
  faded = false,
  creditsLift = 0,
  className = '',
}: RouteMapProps): JSX.Element => {
  const { container, map } = useMap(center, interactive, creditsLift);
  useLines(map, lines);
  useFaded(map, faded);
  useFrame(map, chase ? null : frame, { brisk, padding });
  useCursor(map, cursor, chase ? (track ?? null) : null);
  usePointing(map, track, onPoint);
  useSketch(map, sketch);

  useClimbs(map, markers);
  const room = useMemo(() => roomOf(markers), [markers]);
  useRoom(map, room);
  // After the frame, so that the rider wins where both would move the map.
  useRider(map, follow);

  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: colors.mapLand }}>
      <section ref={container} className="size-full" aria-label={label} />
      {map === null
        ? null
        : markers.map(({ key, kind, label: name, ...place }) =>
            kind === 'climb' ? null : (
              <Pin key={key} map={map} place={place} above={1}>
                <Mark kind={kind} label={name} />
              </Pin>
            ),
          )}
    </div>
  );
};
