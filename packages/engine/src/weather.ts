import type {
  Forecast,
  Section,
  SectionConditions,
  Sky,
  TrackPoint,
  Traffic,
  WeatherTile,
  WindEffect,
  WindHour,
} from '@odo/contract';

import {
  bearingBetween,
  bearingDifference,
  normalizeBearing,
  pointAt,
  toLatLon,
  trackLength,
} from './geo.ts';

export type WeatherHour = {
  /** Milliseconds since the epoch. */
  readonly time: number;
  readonly temperature: number;
  readonly rainChance: number;
  readonly rain: number;
  readonly code: number;
  readonly cloudCover: number;
  readonly windSpeed: number;
  readonly windFrom: number;
  readonly gusts: number;
  readonly night: boolean;
};

export type WeatherStation = {
  /** Metres from the start of the route. */
  readonly at: number;
  readonly hours: readonly WeatherHour[];
  readonly sunrises: readonly number[];
  readonly sunsets: readonly number[];
};

export type Moving = {
  readonly start: number;
  /** Seconds. */
  readonly duration: number;
  readonly distance: number;
};

const HOUR = 3_600_000;

export const timeAt = (moving: Moving, at: number): number =>
  moving.start + (at / moving.distance) * moving.duration * 1000;

/** Weather codes of the World Meteorological Organization. */
export const skyOf = (code: number): Sky => {
  if (code <= 1) {
    return 'sunny';
  }
  if (code === 2) {
    return 'partly_cloudy';
  }
  if (code === 3) {
    return 'cloudy';
  }
  if (code <= 48) {
    return 'fog';
  }
  if (code <= 57) {
    return 'drizzle';
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return 'snow';
  }
  return code >= 95 ? 'thunderstorm' : 'rain';
};

const closest = <Item>(items: readonly Item[], distanceTo: (item: Item) => number): Item | undefined => {
  let best: Item | undefined;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const item of items) {
    const distance = distanceTo(item);
    if (distance < bestDistance) {
      best = item;
      bestDistance = distance;
    }
  }
  return best;
};

/** The weather when and where the rider will be. */
export const weatherAt = (
  stations: readonly WeatherStation[],
  at: number,
  time: number,
): WeatherHour | undefined => {
  const station = closest(stations, (item) => Math.abs(item.at - at));
  const hour = closest(station?.hours ?? [], (item) => Math.abs(item.time - time));
  return hour !== undefined && Math.abs(hour.time - time) <= HOUR ? hour : undefined;
};

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

export const compassOf = (bearing: number): WindHour['compass'] =>
  COMPASS[Math.round(normalizeBearing(bearing) / 45) % COMPASS.length] ?? 'N';

/** Every whole hour of the ride, so the strip always shows its beginning and end. */
const hoursOf = (moving: Moving): number[] => {
  const end = moving.start + moving.duration * 1000;
  const first = Math.floor(moving.start / HOUR) * HOUR;
  const hours: number[] = [];
  for (let time = first; time <= end + HOUR / 2; time += HOUR) {
    hours.push(time);
  }
  return hours;
};

const iso = (time: number): string => new Date(time).toISOString();
const positionAt = (moving: Moving, time: number): number =>
  Math.max(0, Math.min(1, (time - moving.start) / (moving.duration * 1000))) * moving.distance;
const tilesOf = (stations: readonly WeatherStation[], moving: Moving): WeatherTile[] => {
  const hours = hoursOf(moving).flatMap((time): WeatherTile[] => {
    const weather = weatherAt(stations, positionAt(moving, time), time);
    return weather === undefined
      ? []
      : [
          {
            night: weather.night,
            rainChance: weather.rainChance,
            sky: skyOf(weather.code),
            temperature: Math.round(weather.temperature),
            time: iso(time),
            type: 'hour',
          },
        ];
  });
  const end = moving.start + moving.duration * 1000;
  const during = (time: number): boolean => time >= moving.start && time <= end + HOUR / 2;
  const [first] = stations;
  const suns: WeatherTile[] = [
    ...(first?.sunrises ?? [])
      .filter(during)
      .map((time): WeatherTile => ({ time: iso(time), type: 'sunrise' })),
    ...(first?.sunsets ?? [])
      .filter(during)
      .map((time): WeatherTile => ({ time: iso(time), type: 'sunset' })),
  ];
  return [...hours, ...suns].toSorted((a, b) => Date.parse(a.time) - Date.parse(b.time));
};

const windHours = (stations: readonly WeatherStation[], moving: Moving): WindHour[] =>
  hoursOf(moving).flatMap((time) => {
    const weather = weatherAt(stations, positionAt(moving, time), time);
    return weather === undefined
      ? []
      : [
          {
            compass: compassOf(weather.windFrom),
            from: weather.windFrom,
            speed: Math.round(weather.windSpeed),
            time: iso(time),
          },
        ];
  });

/** Splits the wind into what pushes or brakes the rider and what comes from the side. */
export const windEffects = (
  track: readonly TrackPoint[],
  stations: readonly WeatherStation[],
  moving: Moving,
  count = 48,
): WindEffect[] => {
  const length = trackLength(track);
  const reach = Math.max(150, length / count);
  const raw = Array.from({ length: count + 1 }, (_, index) => (length * index) / count).flatMap((at) => {
    const weather = weatherAt(stations, at, timeAt(moving, at));
    if (weather === undefined) {
      return [];
    }
    const heading = bearingBetween(
      toLatLon(pointAt(track, Math.max(0, at - reach))),
      toLatLon(pointAt(track, Math.min(length, at + reach))),
    );
    const angle = (bearingDifference(heading, weather.windFrom + 180) * Math.PI) / 180;
    return [{ at, cross: Math.sin(angle) * weather.windSpeed, effect: Math.cos(angle) * weather.windSpeed }];
  });
  return raw.map((point, index) => {
    const window = raw.slice(Math.max(0, index - 1), index + 2);
    const mean = (pick: (item: WindEffect) => number): number =>
      Math.round((window.reduce((sum, item) => sum + pick(item), 0) / window.length) * 10) / 10;
    return { at: point.at, cross: mean((item) => item.cross), effect: mean((item) => item.effect) };
  });
};

const temperatureWord = (temperature: number): string => {
  if (temperature < 3) {
    return 'freezing';
  }
  if (temperature < 10) {
    return 'cold';
  }
  if (temperature < 17) {
    return 'cool';
  }
  if (temperature < 23) {
    return 'mild';
  }
  return temperature < 29 ? 'warm' : 'hot';
};

const SKY_WORDS: Readonly<Record<Sky, string>> = {
  cloudy: 'an overcast sky',
  drizzle: 'a little drizzle',
  fog: 'patches of fog',
  partly_cloudy: 'some light clouds',
  rain: 'rain',
  snow: 'snow',
  sunny: 'clear skies',
  thunderstorm: 'thunderstorms',
};

const BADNESS: readonly Sky[] = [
  'sunny',
  'partly_cloudy',
  'cloudy',
  'fog',
  'drizzle',
  'rain',
  'snow',
  'thunderstorm',
];

/** Percent from which rain is worth a word, even where the hour itself is only called cloudy. */
export const LIKELY_RAIN = 60;

const describeWeather = (tiles: readonly WeatherTile[]): string => {
  const hours = tiles.filter((tile) => tile.type === 'hour');
  if (hours.length === 0) {
    return '';
  }
  const mean = hours.reduce((sum, tile) => sum + tile.temperature, 0) / hours.length;
  const worst = hours.reduce<Sky>(
    (sky, tile) => (BADNESS.indexOf(tile.sky) > BADNESS.indexOf(sky) ? tile.sky : sky),
    'sunny',
  );
  const dry = BADNESS.indexOf(worst) < BADNESS.indexOf('drizzle');
  const chance = Math.max(...hours.map((tile) => tile.rainChance));
  const rain = dry && chance >= LIKELY_RAIN ? ', and probably some rain' : '';
  return `Expect ${temperatureWord(mean)} weather with ${SKY_WORDS[worst]}${rain}.`;
};

const third = (at: number, distance: number): string => {
  const share = at / distance;
  if (share < 1 / 3) {
    return 'at the start of';
  }
  return share < 2 / 3 ? 'halfway through' : 'at the end of';
};

/** Which part of the ride is windy: most of it, one half, or only around the windiest spot. */
const windyPart = (
  effects: readonly WindEffect[],
  strength: (effect: WindEffect) => number,
  at: number,
  distance: number,
): string => {
  const most = Math.max(...effects.map(strength));
  const shareOf = (part: readonly WindEffect[]): number =>
    part.filter((effect) => strength(effect) >= most / 2).length / Math.max(1, part.length);
  const first = shareOf(effects.filter((effect) => effect.at < distance / 2));
  const second = shareOf(effects.filter((effect) => effect.at >= distance / 2));
  if (first > 0.6 && second > 0.6) {
    return 'for most of';
  }
  if (Math.max(first, second) > 0.6 && Math.min(first, second) < 0.3) {
    return `in the ${first > second ? 'first' : 'second'} half of`;
  }
  return third(at, distance);
};

const describeWind = (effects: readonly WindEffect[], distance: number): string => {
  const strongest = (value: (effect: WindEffect) => number): WindEffect | undefined =>
    closest(effects, (effect) => -value(effect));
  const head = strongest((effect) => -effect.effect);
  const cross = strongest((effect) => effect.cross);
  const tail = strongest((effect) => effect.effect);
  if (head === undefined || cross === undefined || tail === undefined) {
    return '';
  }
  if (Math.max(-head.effect, cross.cross, tail.effect) < 10) {
    return 'Barely any wind to speak of.';
  }
  if (cross.cross > 25 && cross.cross > -head.effect) {
    return `Expect some heavy crosswinds ${windyPart(effects, (effect) => effect.cross, cross.at, distance)} your ride.`;
  }
  if (-head.effect > tail.effect) {
    return `Expect ${-head.effect > 22 ? 'a strong' : 'some'} headwind ${windyPart(effects, (effect) => -effect.effect, head.at, distance)} your ride.`;
  }
  return `Enjoy a tailwind ${windyPart(effects, (effect) => effect.effect, tail.at, distance)} your ride.`;
};

export const buildForecast = (
  track: readonly TrackPoint[],
  stations: readonly WeatherStation[],
  moving: Moving,
): Forecast | null => {
  const tiles = tilesOf(stations, moving);
  if (!tiles.some((tile) => tile.type === 'hour')) {
    return null;
  }
  const windEffect = windEffects(track, stations, moving);
  return {
    tiles,
    weatherText: describeWeather(tiles),
    wind: windHours(stations, moving),
    windEffect,
    windText: describeWind(windEffect, moving.distance),
  };
};

const SECTION_SKY: Readonly<Record<Sky, string>> = {
  cloudy: 'Cloudy',
  drizzle: 'Drizzle',
  fog: 'Foggy',
  partly_cloudy: 'Partly cloudy',
  rain: 'Rainy',
  snow: 'Snowy',
  sunny: 'Sunny',
  thunderstorm: 'Stormy',
};

const sectionWeatherTitle = (sky: Sky, night: boolean, temperature: number): string => {
  const base = sky === 'sunny' && night ? 'Clear' : SECTION_SKY[sky];
  return sky === 'sunny' || sky === 'partly_cloudy' ? `${base} & ${temperatureWord(temperature)}` : base;
};

const TRAFFIC_TEXT: Readonly<Record<Traffic, readonly [string, string]>> = {
  high: ['High traffic', 'Frequent stops'],
  low: ['Low traffic', 'Good flow'],
  medium: ['Medium traffic', 'Some stops'],
};

const trafficFactor = (localHour: number, weekend: boolean): number => {
  if (localHour >= 21 || localHour < 6) {
    return 0.4;
  }
  const rush = (localHour >= 7 && localHour < 9) || (localHour >= 16 && localHour < 19);
  return rush && !weekend ? 1.5 : 1;
};

/** An estimate from road types and the hour: odo has no live traffic feed. */
export const expectedTraffic = (section: Section, localHour: number, weekend: boolean): Traffic => {
  const factor = trafficFactor(localHour, weekend);
  const load = (section.carShare + (section.kind === 'town' ? 0.25 : 0)) * factor;
  if (load < 0.3) {
    return 'low';
  }
  return load < 0.65 ? 'medium' : 'high';
};

export const sectionConditions = (
  section: Section,
  stations: readonly WeatherStation[],
  moving: Moving,
  offsetSeconds: number,
): SectionConditions => {
  const middle = (section.from + section.to) / 2;
  const time = timeAt(moving, middle);
  const weather = weatherAt(stations, middle, time);
  const local = new Date(time + offsetSeconds * 1000);
  const traffic = expectedTraffic(section, local.getUTCHours(), [0, 6].includes(local.getUTCDay()));
  const [trafficTitle, trafficText] = TRAFFIC_TEXT[traffic];
  return {
    traffic,
    trafficText,
    trafficTitle,
    weather:
      weather === undefined
        ? null
        : {
            sky: skyOf(weather.code),
            night: weather.night,
            temperature: Math.round(weather.temperature),
            title: sectionWeatherTitle(skyOf(weather.code), weather.night, weather.temperature),
          },
  };
};
