import type { TrackPoint } from '@odo/contract';
import { FIRST_ABOVE_ROUTE } from '@odo/map-style';
import { GeoJSONSource } from 'maplibre-gl';
import type { ExpressionSpecification, Map as MapLibre } from 'maplibre-gl';
import { useEffect } from 'react';

import { enlarged } from '#web/lib/enlarged.ts';
import { calm } from '#web/lib/motion.ts';

/** A loop that odo only tries. It has no edge yet, because nothing is decided. */
export type Sketch = { readonly track: readonly TrackPoint[]; readonly color: string };

const SKETCH = 'odo-sketch';
const WIDTH = 5;
/** Milliseconds from the first metre to the last. */
const DRAWING = 900;

const inAndOut = (share: number): number => (share < 0.5 ? 4 * share ** 3 : 1 - (2 - 2 * share) ** 3 / 2);

/** The line as far as the pen has come. */
const upTo = (share: number, color: string): ExpressionSpecification => [
  'step',
  ['line-progress'],
  share > 0 ? color : 'transparent',
  Math.max(0.001, Math.min(1, share)),
  share < 1 ? 'transparent' : color,
];

/** Draws a sketch on the map, from the start all the way around. */
export const useSketch = (map: MapLibre | null, sketch: Sketch | null): void => {
  useEffect(() => {
    if (map === null) {
      return;
    }
    if (map.getSource(SKETCH) === undefined) {
      map.addSource(SKETCH, {
        data: { features: [], type: 'FeatureCollection' },
        lineMetrics: true,
        type: 'geojson',
      });
      map.addLayer(
        {
          id: SKETCH,
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-width': WIDTH * enlarged() },
          source: SKETCH,
          type: 'line',
        },
        FIRST_ABOVE_ROUTE,
      );
    }
    const source = map.getSource(SKETCH);
    if (!(source instanceof GeoJSONSource) || sketch === null) {
      return;
    }
    const { color, track } = sketch;
    map.setPaintProperty(SKETCH, 'line-gradient', upTo(calm() ? 1 : 0, color));
    void source.setData({
      geometry: { coordinates: track.map(([lon, lat]) => [lon, lat]), type: 'LineString' },
      properties: {},
      type: 'Feature',
    });
    const began = performance.now();
    let frame = 0;
    const draw = (): void => {
      const share = Math.min(1, (performance.now() - began) / DRAWING);
      map.setPaintProperty(SKETCH, 'line-gradient', upTo(inAndOut(share), color));
      if (share < 1) {
        frame = requestAnimationFrame(draw);
      }
    };
    if (!calm()) {
      draw();
    }
    return () => {
      cancelAnimationFrame(frame);
      void source.setData({ features: [], type: 'FeatureCollection' });
    };
  }, [map, sketch]);
};
