import 'maplibre-gl/dist/maplibre-gl.css';
import type { LatLon, TrackPoint } from '@odo/contract';
import { bounds, nearestOnTrack, pointAt, toLatLon } from '@odo/engine';
import { colors, mapStyle } from '@odo/map-style';
import type { Feature, FeatureCollection } from 'geojson';
import { AttributionControl, GeoJSONSource, Map as MapLibre, Marker, setWorkerUrl } from 'maplibre-gl';
import type { MapMouseEvent } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useEffect, useRef, useState } from 'react';
import type { JSX } from 'react';

setWorkerUrl(workerUrl);

export type MapLine = {
  readonly track: readonly TrackPoint[];
  readonly color: string;
  /** Pixels, at every zoom. */
  readonly width: number;
  /** Flat ends, for lines that continue in another colour. They lie on top of the round ones. */
  readonly flat?: boolean;
};

export type MapMarker = LatLon & {
  readonly key: string;
  readonly kind: 'climb' | 'home' | 'rider' | 'start' | 'stop';
  readonly label?: string;
  /** Pixels to the right and down from its place. */
  readonly offset?: [number, number];
};

type Padding = {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
};

type RouteMapProps = {
  readonly label: string;
  readonly lines: readonly MapLine[];
  readonly markers: readonly MapMarker[];
  /** The part of the world to show. The camera moves there whenever this changes. */
  readonly frame: readonly TrackPoint[] | null;
  readonly center: LatLon;
  readonly padding?: Padding;
  readonly interactive?: boolean;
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

const SOURCE = 'odo-routes';
const CREDITS_SHOWN = 5000;
const NO_PADDING: Padding = { bottom: 36, left: 36, right: 36, top: 36 };
/** How much closer than the whole ride the map gets while it follows the cursor. */
const CHASE_ZOOM = Math.log2(2.2);
/** The share of the way to its goal that the camera covers in a frame. */
const CHASE_PACE = 0.08;
/** Pixels between the mouse and the route within which it counts as pointed at. */
const REACH = 16;
const FADE = 0.38;

const HOUSE =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>';

const MARKER_CLASS: Readonly<Record<MapMarker['kind'], string>> = {
  climb:
    'numbers grid size-[18px] place-items-center rounded-full bg-ink text-[11px] leading-none text-white',
  home: 'grid size-9 place-items-center rounded-full bg-ink text-white shadow-float',
  rider: 'size-6 rounded-full border-4 border-white bg-[#2f7cf6] shadow-float',
  start: 'size-4 rounded-full border-[3px] border-white bg-ink shadow-float',
  stop: 'size-5 rounded-full border-4 border-white bg-primary shadow-float',
};

const toFeature = ({ track, color, width, flat = false }: MapLine, order: number): Feature => ({
  geometry: { coordinates: track.map(([lon, lat]) => [lon, lat]), type: 'LineString' },
  properties: { color, flat, order, width },
  type: 'Feature',
});

const collection = (lines: readonly MapLine[]): FeatureCollection => ({
  features: lines.filter((line) => line.track.length > 1).map(toFeature),
  type: 'FeatureCollection',
});

const addRouteLayers = (map: MapLibre): void => {
  const labels = map.getStyle().layers.find(({ type }) => type === 'symbol');
  map.addLayer(
    {
      id: 'odo-fade',
      paint: { 'background-color': colors.background, 'background-opacity': 0 },
      type: 'background',
    },
    labels?.id,
  );
  map.addSource(SOURCE, { data: collection([]), type: 'geojson' });
  map.addLayer({
    id: 'odo-route',
    filter: ['!', ['get', 'flat']],
    layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['get', 'order'] },
    paint: { 'line-color': ['get', 'color'], 'line-width': ['get', 'width'] },
    source: SOURCE,
    type: 'line',
  });
  map.addLayer({
    id: 'odo-paint',
    filter: ['get', 'flat'],
    layout: { 'line-cap': 'butt', 'line-join': 'round', 'line-sort-key': ['get', 'order'] },
    paint: { 'line-color': ['get', 'color'], 'line-width': ['get', 'width'] },
    source: SOURCE,
    type: 'line',
  });
};

const createMarker = ({ kind, label, offset = [0, 0] }: MapMarker): Marker => {
  const element = document.createElement('div');
  element.className = MARKER_CLASS[kind];
  if (kind === 'home') {
    element.innerHTML = HOUSE;
  }
  if (kind === 'climb') {
    element.textContent = label ?? '';
    return new Marker({ element, offset });
  }
  if (label !== undefined) {
    element.title = label;
  }
  return new Marker({ element });
};

const calm = (): boolean => globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A dot that moves with the cursor, and with it the map if it should. */
const useCursor = (
  map: MapLibre | null,
  cursor: LatLon | null,
  chased: readonly TrackPoint[] | null,
): void => {
  const dot = useRef<Marker>(null);
  useEffect(() => {
    if (map === null || cursor === null) {
      dot.current?.remove();
      dot.current = null;
      return;
    }
    if (dot.current === null) {
      const element = document.createElement('div');
      element.className =
        'pointer-events-none z-10 size-5 rounded-full border-[3px] border-white bg-ink shadow-float';
      dot.current = new Marker({ element }).setLngLat(cursor).addTo(map);
    } else {
      dot.current.setLngLat(cursor);
    }
    const whole = chased === null ? undefined : map.cameraForBounds(bounds(chased), { padding: 36 });
    if (whole?.zoom !== undefined) {
      const { lat, lng } = map.getCenter();
      const zoom = map.getZoom();
      map.jumpTo({
        center: [lng + (cursor.lon - lng) * CHASE_PACE, lat + (cursor.lat - lat) * CHASE_PACE],
        zoom: zoom + (whole.zoom + CHASE_ZOOM - zoom) * CHASE_PACE,
      });
    }
  }, [map, cursor, chased]);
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

/** Puts the map on the page and resolves once routes can be drawn on it. */
const useMap = (
  center: LatLon,
  interactive: boolean,
  creditsLift: number,
): { readonly container: React.RefObject<HTMLElement | null>; readonly map: MapLibre | null } => {
  const container = useRef<HTMLElement>(null);
  const first = useRef(center);
  const [map, setMap] = useState<MapLibre | null>(null);
  useEffect(() => {
    if (container.current === null) {
      return;
    }
    const created = new MapLibre({
      attributionControl: false,
      center: first.current,
      container: container.current,
      dragRotate: false,
      interactive,
      pitchWithRotate: false,
      style: mapStyle(),
      zoom: 12,
    });
    created.touchZoomRotate.disableRotation();
    created.addControl(
      new AttributionControl({ compact: true }),
      creditsLift > 0 ? 'bottom-left' : 'bottom-right',
    );
    created
      .getContainer()
      .querySelector<HTMLElement>('.maplibregl-ctrl-bottom-left')
      ?.style.setProperty('bottom', `${creditsLift}px`);
    // Everyone gets to read the credits, then they fold into their button and free the map.
    const fold = setTimeout(() => {
      const credits = created.getContainer().querySelector('.maplibregl-compact-show');
      credits?.classList.remove('maplibregl-compact-show');
      credits?.removeAttribute('open');
    }, CREDITS_SHOWN);
    // Does not wait for tiles, so routes also show on a slow connection.
    created.once('styledata', () => {
      addRouteLayers(created);
      setMap(created);
    });
    return () => {
      clearTimeout(fold);
      setMap(null);
      created.remove();
    };
  }, [interactive, creditsLift]);
  return { container, map };
};

export const RouteMap = ({
  label,
  lines,
  markers,
  frame,
  center,
  padding = NO_PADDING,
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
  const { top, bottom, left, right } = padding;
  useCursor(map, cursor, chase ? (track ?? null) : null);
  usePointing(map, track, onPoint);

  useEffect(() => {
    map?.setPaintProperty('odo-fade', 'background-opacity', faded ? FADE : 0);
  }, [map, faded]);

  useEffect(() => {
    const source = map?.getSource(SOURCE);
    if (source instanceof GeoJSONSource) {
      void source.setData(collection(lines));
    }
  }, [map, lines]);

  useEffect(() => {
    if (map === null) {
      return;
    }
    const shown = markers.map((marker) => createMarker(marker).setLngLat(marker).addTo(map));
    return () => {
      for (const marker of shown) {
        marker.remove();
      }
    };
  }, [map, markers]);

  useEffect(() => {
    if (map !== null && frame !== null && frame.length > 1 && !chase) {
      // The box may just have changed with what it shows, and the map only notices later.
      map.resize();
      map.fitBounds(bounds(frame), {
        duration: calm() ? 0 : 700,
        maxZoom: 15,
        padding: { bottom, left, right, top },
      });
    }
  }, [map, frame, chase, top, bottom, left, right]);

  useEffect(() => {
    if (map !== null && follow !== null) {
      map.easeTo({ center: follow, duration: calm() ? 0 : 600, zoom: Math.max(map.getZoom(), 15.5) });
    }
  }, [map, follow]);

  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: colors.mapLand }}>
      <section ref={container} className="size-full" aria-label={label} />
    </div>
  );
};
