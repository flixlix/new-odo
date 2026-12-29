import type { LatLon } from '@odo/contract';

const EQUATOR = 40_075_016.7;

const radians = (degrees: number): number => (degrees * Math.PI) / 180;

/** Where a place is on the square map of the world that map tiles are cut from, both ways from 0 to 1. */
export const onMap = ({ lat, lon }: LatLon): { readonly x: number; readonly y: number } => ({
  x: (lon + 180) / 360,
  y: (1 - Math.asinh(Math.tan(radians(lat))) / Math.PI) / 2,
});

/** How wide the square map is at a latitude, in metres on the ground. */
export const mapWidth = (lat: number): number => EQUATOR * Math.cos(radians(lat));
