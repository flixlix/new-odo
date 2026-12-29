import type { LatLon, TrackPoint } from '@odo/contract';
import { bounds } from '@odo/engine';
import { colors, FIRST_ABOVE_ROUTE, mapStyle } from '@odo/map-style';
import type { Feature, FeatureCollection } from 'geojson';
import { AttributionControl, GeoJSONSource, Map as MapLibre, Marker, setWorkerUrl } from 'maplibre-gl';
import type { ExpressionSpecification, SymbolLayerSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useEffect, useRef, useState } from 'react';

import { enlarged } from '#web/lib/enlarged.ts';
import { abrupt } from '#web/lib/motion.ts';

setWorkerUrl(workerUrl);

export type MapLine = {
  readonly track: readonly TrackPoint[];
  readonly color: string;
  /** Pixels, at every zoom. */
  readonly width: number;
  /** Flat ends, for lines that continue in another colour. They lie on top of the round ones. */
  readonly flat?: boolean;
};

export type Padding = {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
};

const SOURCE = 'odo-routes';
const MARKS = 'odo-marks';
const CREDITS_SHOWN = 5000;
/** How much closer than the whole ride the map gets while it follows the cursor. */
const CHASE_ZOOM = Math.log2(2.2);
/** The share of the way to its goal that the camera covers in a frame. */
const CHASE_PACE = 0.08;
/** The same curve as `--ease-swift`. */
const swift = (share: number): number => 1 - (1 - share) ** 5;
const FADE = 0.3;

const toFeature = ({ track, color, width, flat = false }: MapLine, order: number): Feature => ({
  geometry: { coordinates: track.map(([lon, lat]) => [lon, lat]), type: 'LineString' },
  properties: { color, flat, order, width },
  type: 'Feature',
});

const collection = (lines: readonly MapLine[]): FeatureCollection => ({
  features: lines.filter((line) => line.track.length > 1).map(toFeature),
  type: 'FeatureCollection',
});

/** A mark on the map, and how many pixels names keep clear of around it. */
export type Room = LatLon & { readonly size: number };

const marksOf = (marks: readonly Room[]): FeatureCollection => ({
  features: marks.map(({ lat, lon, size }) => ({
    geometry: { coordinates: [lon, lat], type: 'Point' },
    properties: { size },
    type: 'Feature',
  })),
  type: 'FeatureCollection',
});

/** Letters that nobody sees. The map places them first, so that names of places step aside for them. */
const roomFor = (
  id: string,
  source: string,
  size: ExpressionSpecification | number,
  layout: SymbolLayerSpecification['layout'] = {},
): SymbolLayerSpecification => ({
  id,
  layout: {
    'text-allow-overlap': true,
    'text-field': 'O',
    'text-font': ['Noto Sans Regular'],
    'text-padding': 1,
    'text-size': size,
    ...layout,
  },
  paint: { 'text-opacity': 0 },
  source,
  type: 'symbol',
});

const addRouteLayers = (map: MapLibre): void => {
  const width: ExpressionSpecification = ['*', ['get', 'width'], enlarged()];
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
  map.addLayer(
    {
      id: 'odo-route',
      filter: ['!', ['get', 'flat']],
      layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['get', 'order'] },
      paint: { 'line-color': ['get', 'color'], 'line-width': width },
      source: SOURCE,
      type: 'line',
    },
    FIRST_ABOVE_ROUTE,
  );
  map.addLayer(
    {
      id: 'odo-paint',
      filter: ['get', 'flat'],
      layout: { 'line-cap': 'butt', 'line-join': 'round', 'line-sort-key': ['get', 'order'] },
      paint: { 'line-color': ['get', 'color'], 'line-width': width },
      source: SOURCE,
      type: 'line',
    },
    FIRST_ABOVE_ROUTE,
  );
  map.addLayer({
    ...roomFor('odo-route-room', SOURCE, 9 * enlarged(), {
      'symbol-placement': 'line',
      'symbol-spacing': 16,
    }),
    filter: ['!', ['get', 'flat']],
  });
  map.addSource(MARKS, { data: marksOf([]), type: 'geojson' });
  map.addLayer(roomFor('odo-marks-room', MARKS, ['*', ['get', 'size'], enlarged()]));
};

export const useLines = (map: MapLibre | null, lines: readonly MapLine[]): void => {
  useEffect(() => {
    const source = map?.getSource(SOURCE);
    if (source instanceof GeoJSONSource) {
      void source.setData(collection(lines));
    }
  }, [map, lines]);
};

/** Keeps the names of places away from the marks. */
export const useRoom = (map: MapLibre | null, marks: readonly Room[]): void => {
  useEffect(() => {
    const source = map?.getSource(MARKS);
    if (source instanceof GeoJSONSource) {
      void source.setData(marksOf(marks));
    }
  }, [map, marks]);
};

/** Steps the map back behind a route that carries information. */
export const useFaded = (map: MapLibre | null, faded: boolean): void => {
  useEffect(() => {
    map?.setPaintProperty('odo-fade', 'background-opacity', faded ? FADE : 0);
  }, [map, faded]);
};

/** Moves the camera to a part of the world whenever it changes. */
export const useFrame = (
  map: MapLibre | null,
  frame: readonly TrackPoint[] | null,
  {
    brisk = false,
    padding: { top, bottom, left, right },
  }: { readonly brisk?: boolean; readonly padding: Padding },
): void => {
  useEffect(() => {
    if (map !== null && frame !== null && frame.length > 1) {
      // The box may just have changed with what it shows, and the map only notices later.
      map.resize();
      map.fitBounds(bounds(frame), {
        ...(brisk ? { duration: 350, easing: swift } : { duration: 700 }),
        ...(abrupt() ? { duration: 0 } : {}),
        maxZoom: 15,
        padding: {
          bottom: bottom * enlarged(),
          left: left * enlarged(),
          right: right * enlarged(),
          top: top * enlarged(),
        },
      });
    }
  }, [map, frame, brisk, top, bottom, left, right]);
};

/** A dot that moves with the cursor, and with it the map if it should. */
export const useCursor = (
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

/** Puts the map on the page and resolves once routes can be drawn on it. */
export const useMap = (
  center: LatLon,
  interactive: boolean,
  creditsLift: number,
  thankAlso = '',
): { readonly container: React.RefObject<HTMLElement | null>; readonly map: MapLibre | null } => {
  const container = useRef<HTMLElement>(null);
  const first = useRef(center);
  const thanks = useRef(thankAlso);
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
      new AttributionControl({ compact: true, customAttribution: thanks.current }),
      creditsLift > 0 ? 'bottom-left' : 'bottom-right',
    );
    created
      .getContainer()
      .querySelector<HTMLElement>('.maplibregl-ctrl-bottom-left')
      ?.style.setProperty('bottom', `${creditsLift}px`);
    // The browser would show it late and small, and screen readers have the label.
    created.getContainer().querySelector('.maplibregl-ctrl-attrib-button')?.removeAttribute('title');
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
