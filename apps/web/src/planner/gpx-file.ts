import type { LatLon } from '@odo/contract';
import { distanceBetween } from '@odo/engine';

export type GpxFile = { readonly name: string | null; readonly line: readonly LatLon[] };

/** Points closer together than this say nothing new about where a ride goes. */
const APART = 12;

const thinned = (line: readonly LatLon[]): LatLon[] => {
  const kept: LatLon[] = [];
  for (const [index, place] of line.entries()) {
    const last = kept.at(-1);
    if (last === undefined || index === line.length - 1 || distanceBetween(last, place) >= APART) {
      kept.push(place);
    }
  }
  return kept;
};

/** Reads a track or a route, whichever the file has. */
export const readGpx = (text: string): GpxFile | null => {
  const file = new DOMParser().parseFromString(text, 'application/xml');
  const placesOf = (name: string): LatLon[] =>
    [...file.querySelectorAll(name)].flatMap((element) => {
      const lat = Number(element.getAttribute('lat') ?? Number.NaN);
      const lon = Number(element.getAttribute('lon') ?? Number.NaN);
      return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [{ lat, lon }] : [];
    });
  const track = placesOf('trkpt');
  const line = thinned(track.length > 1 ? track : placesOf('rtept'));
  const name = file.querySelector('trk > name, rte > name, metadata > name')?.textContent.trim() ?? '';
  return line.length < 2 ? null : { line, name: name === '' ? null : name.slice(0, 80) };
};
