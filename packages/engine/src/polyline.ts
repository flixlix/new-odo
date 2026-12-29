import type { LatLon } from '@odo/contract';

const SCALE = 1e6;

/** Google's way to pack a line into a word, with the six decimals that Valhalla uses. */
export const encodeLine = (points: readonly LatLon[]): string => {
  let text = '';
  const push = (difference: number): void => {
    let value = difference < 0 ? -difference * 2 - 1 : difference * 2;
    while (value >= 32) {
      text += String.fromCodePoint((value % 32) + 32 + 63);
      value = Math.floor(value / 32);
    }
    text += String.fromCodePoint(value + 63);
  };
  let lat = 0;
  let lon = 0;
  for (const point of points) {
    const nextLat = Math.round(point.lat * SCALE);
    const nextLon = Math.round(point.lon * SCALE);
    push(nextLat - lat);
    push(nextLon - lon);
    lat = nextLat;
    lon = nextLon;
  }
  return text;
};

export const decodeLine = (text: string): LatLon[] => {
  const points: LatLon[] = [];
  let index = 0;
  const next = (): number => {
    let value = 0;
    let factor = 1;
    for (;;) {
      const byte = (text.codePointAt(index) ?? 63) - 63;
      index += 1;
      value += (byte % 32) * factor;
      factor *= 32;
      if (byte < 32) {
        return value % 2 === 1 ? -(value + 1) / 2 : value / 2;
      }
    }
  };
  let lat = 0;
  let lon = 0;
  while (index < text.length) {
    lat += next();
    lon += next();
    points.push({ lat: lat / SCALE, lon: lon / SCALE });
  }
  return points;
};
