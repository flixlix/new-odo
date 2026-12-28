import type { PrepareItem, TerrainSpan, Warning } from '@odo/contract';

import type { RiderModel } from './effort.ts';
import type { WayTags } from './raw-route.ts';
import type { Moving, WeatherHour, WeatherStation } from './weather.ts';
import { LIKELY_RAIN, timeAt, weatherAt } from './weather.ts';

const samplesAlong = (
  stations: readonly WeatherStation[],
  moving: Moving,
): { readonly at: number; readonly weather: WeatherHour }[] =>
  Array.from({ length: 21 }, (_, index) => (moving.distance * index) / 20).flatMap((at) => {
    const weather = weatherAt(stations, at, timeAt(moving, at));
    return weather === undefined ? [] : [{ at, weather }];
  });
const mean = (values: readonly number[]): number =>
  values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
const LITRES = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
const waterItem = (hours: number, temperature: number | null, hilly: boolean): PrepareItem => {
  const heat = temperature === null ? 0 : Math.max(0, temperature - 15) * 0.035;
  const litres = Math.max(0.5, Math.round(hours * (0.5 + heat + (hilly ? 0.1 : 0)) * 2) / 2);
  const text =
    temperature === null
      ? 'Based on the length of your ride, for average weather.'
      : `Based on an average of ${Math.round(temperature)}° along your route.`;
  return {
    count: Math.max(1, Math.ceil(litres / 0.75)),
    kind: 'water',
    text,
    title: `${LITRES.format(litres)} L of water`,
  };
};

const foodItem = (rider: RiderModel, hours: number): PrepareItem => {
  const perHour = { advanced: 240, beginner: 160, expert: 280, intermediate: 200 }[rider.level];
  const kcal = hours < 1 ? 0 : Math.round((hours * perHour * (rider.bike === 'ebike' ? 0.6 : 1)) / 50) * 50;
  return kcal === 0
    ? {
        count: 1,
        kind: 'food',
        text: 'This one is short enough to ride on breakfast.',
        title: 'No food needed',
      }
    : {
        count: 1,
        kind: 'food',
        text: `Take about ${kcal} kcal of food with you to avoid bonking.`,
        title: `${kcal} kcal`,
      };
};

/** What to pack, from the rider, the ride and the forecast. */
export const prepareFor = (
  rider: RiderModel,
  stations: readonly WeatherStation[],
  moving: Moving,
  ascent: number,
): PrepareItem[] => {
  const samples = samplesAlong(stations, moving);
  const known = samples.length > 0;
  const hours = moving.duration / 3600;
  const temperatures = samples.map((sample) => sample.weather.temperature);
  const items: PrepareItem[] = [
    waterItem(hours, known ? mean(temperatures) : null, ascent / (moving.distance / 1000) > 12),
    foodItem(rider, hours),
  ];
  if (known) {
    const chance = Math.max(...samples.map((sample) => sample.weather.rainChance));
    const wet = chance >= 30 || samples.some((sample) => sample.weather.rain > 0);
    items.push(
      wet
        ? {
            count: 1,
            kind: 'rain_jacket',
            text: `Up to ${Math.round(chance)}% chance of rain on the way. Better to have it with you.`,
            title: 'Rain jacket',
          }
        : {
            count: 1,
            kind: 'no_rain_jacket',
            text: "No rain is expected along your route. You don't need any rain equipment.",
            title: 'No rain jacket',
          },
    );
    if (Math.min(...temperatures) < 10) {
      items.push({
        count: 1,
        kind: 'warm_layer',
        text: `It gets down to ${Math.round(Math.min(...temperatures))}°. Bring gloves and a warmer jacket.`,
        title: 'Warm layer',
      });
    }
    if (samples.some((sample) => sample.weather.night)) {
      const all = samples.every((sample) => sample.weather.night);
      items.push({
        count: 1,
        kind: 'lights',
        text: `${all ? 'All' : 'Part'} of this ride is in the dark.`,
        title: 'Lights',
      });
    }
  }
  return items;
};

export type RouteHazard = {
  readonly kind: 'construction' | 'blocked' | 'hazard';
  readonly from: number;
  readonly to: number;
  readonly note: string;
};

const HAZARD_TEXT: Readonly<Record<RouteHazard['kind'], readonly [string, string]>> = {
  blocked: ['Blocked way', 'A rider reported that the way is blocked here. Be ready to turn around.'],
  construction: ['Construction', 'Pay attention to road signs, there is road work in this section.'],
  hazard: ['Hazard', 'A rider reported something to watch out for here.'],
};

/** The longest run of samples that match, as distances. */
const longestRun = <Item extends { readonly at: number }>(
  items: readonly Item[],
  matches: (item: Item) => boolean,
): { readonly from: number; readonly to: number } | null => {
  const runs: { from: number; to: number }[] = [];
  let open = false;
  for (const item of items) {
    const run = runs.at(-1);
    const matching = matches(item);
    if (matching && open && run !== undefined) {
      run.to = item.at;
    } else if (matching) {
      runs.push({ from: item.at, to: item.at });
    }
    open = matching;
  }
  const [best = null] = runs.toSorted((a, b) => b.to - b.from - (a.to - a.from));
  return best;
};

const isShaded = (tags: WayTags): boolean => Number(tags['estimated_forest_class'] ?? 0) >= 4;

/** Share of the distance under trees, as far as the map knows. */
export const shadeShare = (ways: readonly { readonly tags: WayTags; readonly length: number }[]): number => {
  const total = ways.reduce((sum, way) => sum + way.length, 0);
  const shaded = ways.reduce((sum, way) => sum + (isShaded(way.tags) ? way.length : 0), 0);
  return total > 0 ? shaded / total : 0;
};

const weatherWarnings = (stations: readonly WeatherStation[], moving: Moving, shade: number): Warning[] => {
  const samples = samplesAlong(stations, moving);
  if (samples.length === 0) {
    return [];
  }
  const warnings: Warning[] = [];
  const sunny =
    samples.filter(({ weather }) => !weather.night && weather.cloudCover < 45).length / samples.length;
  const exposed = sunny * (1 - shade);
  if (exposed > 0.6 && mean(samples.map(({ weather }) => weather.temperature)) > 17) {
    warnings.push({
      from: null,
      kind: 'sun',
      text: `Around ${Math.round(exposed * 10) * 10}% of your ride will be in the sun. Wear sunscreen to protect yourself.`,
      title: 'Very sunny ride',
      to: null,
    });
  }
  const storm = longestRun(samples, ({ weather }) => weather.code >= 95);
  const rain = storm ?? longestRun(samples, ({ weather }) => weather.rain >= 0.5);
  if (rain !== null) {
    warnings.push({
      kind: 'rain',
      text:
        storm === null
          ? 'Roads will be wet here. Brake early and take corners gently.'
          : 'Thunderstorms are forecast here. Consider starting at another time.',
      title: storm === null ? 'Rain' : 'Thunderstorm',
      ...rain,
    });
  }
  const likely =
    rain === null ? longestRun(samples, ({ weather }) => weather.rainChance >= LIKELY_RAIN) : null;
  if (likely !== null) {
    warnings.push({
      kind: 'rain',
      text: `Up to ${Math.round(Math.max(...samples.map(({ weather }) => weather.rainChance)))}% chance of rain. Take a jacket, and brake early where it is wet.`,
      title: 'Rain is likely',
      ...likely,
    });
  }
  const ice = longestRun(samples, ({ weather }) => weather.temperature <= 2);
  if (ice !== null) {
    warnings.push({
      kind: 'ice',
      text: 'Temperatures are close to freezing. Watch out for icy patches.',
      title: 'Ice',
      ...ice,
    });
  }
  const wind = longestRun(samples, ({ weather }) => weather.windSpeed >= 28 || weather.gusts >= 50);
  if (wind !== null) {
    warnings.push({
      kind: 'wind',
      text: 'There will be some heavy winds here, please pay attention on descents.',
      title: 'Heavy winds',
      ...wind,
    });
  }
  const dark = longestRun(samples, ({ weather }) => weather.night);
  if (dark !== null) {
    warnings.push({
      kind: 'dark',
      text: 'The sun will be down here. Use lights and wear something bright.',
      title: 'Riding in the dark',
      ...dark,
    });
  }
  return warnings;
};

export type WarningInput = {
  readonly terrain: readonly TerrainSpan[];
  readonly hazards: readonly RouteHazard[];
  readonly stations: readonly WeatherStation[];
  readonly moving: Moving;
  readonly shade: number;
};

export const warningsFor = ({ terrain, hazards, stations, moving, shade }: WarningInput): Warning[] => {
  const cobbles = terrain
    .filter((span) => span.kind === 'cobblestones' && span.to - span.from >= 150)
    .toSorted((a, b) => b.to - b.from - (a.to - a.from))
    .slice(0, 3)
    .map(({ from, to }): Warning => ({
      from,
      kind: 'cobblestones',
      text: 'This section contains rough cobblestones that may be dangerous with your bike.',
      title: 'Cobblestones',
      to,
    }));
  const reported = hazards.map((hazard): Warning => {
    const [title, text] = HAZARD_TEXT[hazard.kind];
    return {
      from: hazard.from,
      kind: hazard.kind,
      text: hazard.note === '' ? text : hazard.note,
      title,
      to: hazard.to,
    };
  });
  const placed = [...reported, ...cobbles, ...weatherWarnings(stations, moving, shade)];
  return placed.toSorted((a, b) => (a.from ?? -1) - (b.from ?? -1));
};
