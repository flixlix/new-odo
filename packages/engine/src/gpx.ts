import type { StopPoint, TrackPoint } from '@odo/contract';

export const escapeXml = (text: string): string =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

/** A GPX 1.1 track, which Garmin, Wahoo, Hammerhead, Komoot and Strava all import. */
export const toGpx = (name: string, track: readonly TrackPoint[], stops: readonly StopPoint[]): string => {
  const title = escapeXml(name);
  const waypoints = stops.map(
    (stop) => `  <wpt lat="${stop.lat}" lon="${stop.lon}"><name>${escapeXml(stop.label)}</name></wpt>`,
  );
  const points = track.map(
    ([lon, lat, elevation]) =>
      `      <trkpt lat="${lat}" lon="${lon}"><ele>${elevation.toFixed(1)}</ele></trkpt>`,
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="odo" xmlns="http://www.topografix.com/GPX/1/1">',
    `  <metadata><name>${title}</name></metadata>`,
    ...waypoints,
    '  <trk>',
    `    <name>${title}</name>`,
    '    <type>cycling</type>',
    '    <trkseg>',
    ...points,
    '    </trkseg>',
    '  </trk>',
    '</gpx>',
    '',
  ].join('\n');
};
