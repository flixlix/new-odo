import type { Map as MapLibre } from 'maplibre-gl';
import { useEffect, useMemo, useState } from 'react';

import type { Spot } from './on-the-way.ts';

/** Pixels between two marks, so that each can be seen and clicked. */
const ROOM = 30;

const inPixels = ({ lat, lon }: Spot, zoom: number): readonly [number, number] => {
  const world = 512 * 2 ** zoom;
  return [(lon / 360) * world, (Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI)) * world];
};

/** Only as many places as there is room for. Closer in, the others appear as well. */
export const useApart = (map: MapLibre | null, spots: readonly Spot[]): readonly Spot[] => {
  const [zoom, setZoom] = useState(12);
  useEffect(() => {
    if (map === null) {
      return;
    }
    const read = (): void => {
      setZoom(Math.round(map.getZoom() * 4) / 4);
    };
    read();
    map.on('zoomend', read);
    return () => {
      map.off('zoomend', read);
    };
  }, [map]);
  return useMemo(() => {
    const kept: { readonly spot: Spot; readonly x: number; readonly y: number }[] = [];
    const many = (service: Spot['service']): number =>
      spots.filter((spot) => spot.service === service).length;
    // The rarer and the closer to the ride, the more useful.
    for (const spot of spots.toSorted((a, b) => many(a.service) - many(b.service) || a.offset - b.offset)) {
      const [x, y] = inPixels(spot, zoom);
      if (kept.every((other) => Math.hypot(other.x - x, other.y - y) >= ROOM)) {
        kept.push({ spot, x, y });
      }
    }
    return kept.map(({ spot }) => spot);
  }, [spots, zoom]);
};
