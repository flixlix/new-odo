import type { LatLon } from '@odo/contract';
import { Marker } from 'maplibre-gl';
import type { Map as MapLibre } from 'maplibre-gl';
import { useEffect, useEffectEvent, useMemo } from 'react';
import type { JSX, ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Puts anything on a place of the map. With `onDrop`, it can be taken somewhere else. */
export const Pin = ({
  map,
  place: { lat, lon },
  above = 0,
  lift = 0,
  onDrag,
  onDrop,
  children,
}: {
  readonly map: MapLibre;
  readonly place: LatLon;
  /** Which of two that meet lies on top. */
  readonly above?: number;
  /** Pixels above the place. */
  readonly lift?: number;
  readonly onDrag?: (place: LatLon) => void;
  readonly onDrop?: (place: LatLon) => void;
  readonly children: ReactNode;
}): JSX.Element => {
  const element = useMemo(() => {
    const created = document.createElement('div');
    created.style.zIndex = String(above);
    return created;
  }, [above]);
  const marker = useMemo(
    () => new Marker({ anchor: lift > 0 ? 'bottom' : 'center', element, offset: [0, -lift] }),
    [element, lift],
  );
  const movable = onDrop !== undefined;
  const drag = useEffectEvent(() => {
    const { lat: north, lng } = marker.getLngLat();
    onDrag?.({ lat: north, lon: lng });
  });
  const drop = useEffectEvent(() => {
    const { lat: north, lng } = marker.getLngLat();
    onDrop?.({ lat: north, lon: lng });
  });
  useEffect(() => {
    marker.setLngLat({ lat, lng: lon });
  }, [marker, lat, lon]);
  useEffect(() => {
    marker.addTo(map);
    return () => {
      marker.remove();
    };
  }, [map, marker]);
  useEffect(() => {
    marker.setDraggable(movable);
    marker.on('drag', drag);
    marker.on('dragend', drop);
    return () => {
      marker.off('drag', drag);
      marker.off('dragend', drop);
    };
  }, [marker, movable]);
  return createPortal(children, element);
};
