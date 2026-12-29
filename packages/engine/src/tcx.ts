import type { Route, Turn, TurnKind } from '@odo/contract';

import { pointAt } from './geo.ts';
import { escapeXml } from './gpx.ts';

/** What the format calls a turn. It has no word for slight or sharp ones, so those are in the note. */
const POINT = {
  left: 'Left',
  right: 'Right',
  roundabout: 'Generic',
  sharp_left: 'Left',
  sharp_right: 'Right',
  slight_left: 'Left',
  slight_right: 'Right',
  straight: 'Straight',
  u_turn: 'Generic',
} as const satisfies Record<TurnKind, string>;

const NOTE = {
  left: 'Turn left',
  right: 'Turn right',
  roundabout: 'Take the roundabout',
  sharp_left: 'Turn sharp left',
  sharp_right: 'Turn sharp right',
  slight_left: 'Keep left',
  slight_right: 'Keep right',
  straight: 'Go straight on',
  u_turn: 'Turn around',
} as const satisfies Record<TurnKind, string>;

const noteOf = ({ exit, kind }: Turn): string =>
  kind === 'roundabout' && exit !== null ? `Roundabout, exit ${exit}` : NOTE[kind];

const position = (lat: number, lon: number): string =>
  `<Position><LatitudeDegrees>${lat}</LatitudeDegrees><LongitudeDegrees>${lon}</LongitudeDegrees></Position>`;

/** The longest name that the format allows. */
const NAME_LENGTH = 15;

/** A course with its turns. A GPX file has no place for them. */
export const toTcx = ({
  averageSpeed,
  distance,
  name,
  startTime,
  track,
  turns,
}: Pick<Route, 'averageSpeed' | 'distance' | 'name' | 'startTime' | 'track' | 'turns'>): string => {
  const start = Date.parse(startTime);
  const secondsTo = (at: number): number => (at / 1000 / averageSpeed) * 3600;
  const timeAt = (at: number): string => new Date(start + secondsTo(at) * 1000).toISOString();
  const [[startLon, startLat] = [0, 0]] = track;
  const [endLon, endLat] = track.at(-1) ?? [0, 0];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">',
    '<Courses><Course>',
    `<Name>${escapeXml(name.slice(0, NAME_LENGTH).trim())}</Name>`,
    '<Lap>',
    `<TotalTimeSeconds>${secondsTo(distance).toFixed(0)}</TotalTimeSeconds>`,
    `<DistanceMeters>${distance.toFixed(1)}</DistanceMeters>`,
    position(startLat, startLon).replaceAll('Position>', 'BeginPosition>'),
    position(endLat, endLon).replaceAll('Position>', 'EndPosition>'),
    '<Intensity>Active</Intensity>',
    '</Lap>',
    '<Track>',
    ...track.map(
      ([lon, lat, elevation, at]) =>
        `<Trackpoint><Time>${timeAt(at)}</Time>${position(lat, lon)}<AltitudeMeters>${elevation.toFixed(1)}</AltitudeMeters><DistanceMeters>${at.toFixed(1)}</DistanceMeters></Trackpoint>`,
    ),
    '</Track>',
    ...turns.map((turn) => {
      const [lon, lat] = pointAt(track, turn.at);
      return `<CoursePoint><Name>${POINT[turn.kind]}</Name><Time>${timeAt(turn.at)}</Time>${position(lat, lon)}<PointType>${POINT[turn.kind]}</PointType><Notes>${noteOf(turn)}</Notes></CoursePoint>`;
    }),
    '</Course></Courses>',
    '</TrainingCenterDatabase>',
    '',
  ].join('\n');
};
