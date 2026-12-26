import 'maplibre-gl/dist/maplibre-gl.css';
import type { LatLon, TrackPoint } from '@odo/contract';
import { bounds } from '@odo/engine';
import { colors, mapStyle } from '@odo/map-style';
import type { Feature, FeatureCollection } from 'geojson';
import { AttributionControl, GeoJSONSource, Map as MapLibre, Marker, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useEffect, useRef, useState } from 'react';
import type { JSX } from 'react';

setWorkerUrl(workerUrl);

export type MapLine = {
  readonly track: readonly TrackPoint[];
  readonly color: string;
  /** Ghosts show where the rest of the route goes without asking for attention. */
  readonly ghost?: boolean;
};

export type MapMarker = LatLon & {
  readonly key: string;
  readonly kind: 'home' | 'start' | 'stop' | 'rider' | 'cursor';
  readonly label?: string;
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
  /** Pixels to lift the map credits by, where something covers the bottom of the map. */
  readonly creditsLift?: number;
  readonly className?: string;
};

const SOURCE = 'odo-routes';
const CREDITS_SHOWN = 5000;
const NO_PADDING: Padding = { bottom: 32, left: 32, right: 32, top: 32 };

const HOUSE =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>';

const MARKER_CLASS: Readonly<Record<MapMarker['kind'], string>> = {
  cursor: 'size-4 rounded-full border-[3px] border-white bg-ink shadow-float',
  home: 'grid size-9 place-items-center rounded-full bg-ink text-white shadow-float',
  rider: 'size-6 rounded-full border-4 border-white bg-[#2f7cf6] shadow-float',
  start: 'size-4 rounded-full border-[3px] border-white bg-ink shadow-float',
  stop: 'size-5 rounded-full border-4 border-white bg-primary shadow-float',
};

const toFeature = ({ track, color, ghost = false }: MapLine): Feature => ({
  geometry: { coordinates: track.map(([lon, lat]) => [lon, lat]), type: 'LineString' },
  properties: { color, ghost },
  type: 'Feature',
});

const collection = (lines: readonly MapLine[]): FeatureCollection => ({
  features: lines.filter((line) => line.track.length > 1).map(toFeature),
  type: 'FeatureCollection',
});

const addRouteLayers = (map: MapLibre): void => {
  map.addSource(SOURCE, { data: collection([]), type: 'geojson' });
  const layout = { 'line-cap': 'round', 'line-join': 'round' } as const;
  map.addLayer({
    id: 'odo-ghost',
    filter: ['get', 'ghost'],
    layout,
    paint: { 'line-color': '#FFFFFF', 'line-opacity': 0.9, 'line-width': 5 },
    source: SOURCE,
    type: 'line',
  });
  map.addLayer({
    id: 'odo-casing',
    filter: ['!', ['get', 'ghost']],
    layout,
    paint: { 'line-color': '#FFFFFF', 'line-width': 8.5 },
    source: SOURCE,
    type: 'line',
  });
  map.addLayer({
    id: 'odo-route',
    filter: ['!', ['get', 'ghost']],
    layout,
    paint: { 'line-color': ['get', 'color'], 'line-width': 5 },
    source: SOURCE,
    type: 'line',
  });
};

const createMarker = ({ kind, label }: MapMarker): Marker => {
  const element = document.createElement('div');
  element.className = MARKER_CLASS[kind];
  if (kind === 'home') {
    element.innerHTML = HOUSE;
  }
  if (label !== undefined) {
    element.title = label;
  }
  return new Marker({ element });
};

const calm = (): boolean => globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
  creditsLift = 0,
  className = '',
}: RouteMapProps): JSX.Element => {
  const { container, map } = useMap(center, interactive, creditsLift);
  const { top, bottom, left, right } = padding;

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
    if (map !== null && frame !== null && frame.length > 1) {
      map.fitBounds(bounds(frame), {
        duration: calm() ? 0 : 700,
        maxZoom: 15,
        padding: { bottom, left, right, top },
      });
    }
  }, [map, frame, top, bottom, left, right]);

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
