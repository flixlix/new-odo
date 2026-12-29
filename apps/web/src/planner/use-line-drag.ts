import type { LatLon, TrackPoint } from '@odo/contract';
import { nearestOnTrack, pointAt, toLatLon } from '@odo/engine';
import type { Map as MapLibre, MapMouseEvent } from 'maplibre-gl';
import { useEffect, useEffectEvent } from 'react';

/** Pixels between the mouse and the line within which it counts as on it. */
const REACH = 12;

const placeOf = ({ lngLat }: MapMouseEvent): LatLon => ({ lat: lngLat.lat, lon: lngLat.lng });

type LineDrag = {
  readonly track: readonly TrackPoint[] | null;
  /** Metres along the line under the mouse, or `null` once it is somewhere else. */
  readonly onPoint: (at: number | null) => void;
  /** The mouse took hold of the line at `at` and is now over `place`. */
  readonly onPull: (at: number, place: LatLon) => void;
  readonly onPulled: (at: number, place: LatLon) => void;
  /** A click beside the line. */
  readonly onClick: (place: LatLon) => void;
};

/** The line can be pulled anywhere, and a click beside it adds a point. */
export const useLineDrag = (
  map: MapLibre | null,
  { track, onPoint, onPull, onPulled, onClick }: LineDrag,
): void => {
  const point = useEffectEvent(onPoint);
  const pull = useEffectEvent(onPull);
  const pulled = useEffectEvent(onPulled);
  const click = useEffectEvent(onClick);
  useEffect(() => {
    if (map === null) {
      return;
    }
    const canvas = map.getCanvas();
    let hovered: number | null = null;
    let held: number | null = null;
    let handled = false;
    const isOnMap = (event: MapMouseEvent): boolean => event.originalEvent.target === canvas;
    const hover = (at: number | null): void => {
      if (at !== null || hovered !== null) {
        point(at);
      }
      hovered = at;
      canvas.style.cursor = at === null ? 'crosshair' : 'grab';
    };
    const move = (event: MapMouseEvent): void => {
      if (held !== null) {
        pull(held, placeOf(event));
        return;
      }
      if (track === null || !isOnMap(event) || event.originalEvent.buttons > 0) {
        hover(null);
        return;
      }
      const { at } = nearestOnTrack(track, placeOf(event));
      const near = map.project(toLatLon(pointAt(track, at))).dist(event.point) <= REACH;
      hover(near ? at : null);
    };
    const press = (event: MapMouseEvent): void => {
      handled = false;
      if (hovered !== null && isOnMap(event) && event.originalEvent.button === 0) {
        // The map stays where it is while the line moves.
        event.preventDefault();
        held = hovered;
        handled = true;
        canvas.style.cursor = 'grabbing';
      }
    };
    const release = (event: MapMouseEvent): void => {
      if (held !== null) {
        const at = held;
        held = null;
        hover(null);
        pulled(at, placeOf(event));
      }
    };
    const tap = (event: MapMouseEvent): void => {
      if (isOnMap(event) && !handled) {
        click(placeOf(event));
      }
    };
    const leave = (): void => {
      if (held === null) {
        hover(null);
      }
    };
    canvas.style.cursor = 'crosshair';
    map.on('mousemove', move);
    map.on('mousedown', press);
    map.on('mouseup', release);
    map.on('mouseout', leave);
    map.on('click', tap);
    return () => {
      map.off('mousemove', move);
      map.off('mousedown', press);
      map.off('mouseup', release);
      map.off('mouseout', leave);
      map.off('click', tap);
    };
  }, [map, track]);
};
