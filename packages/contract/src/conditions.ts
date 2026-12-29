import { z } from 'zod';

export const Sky = z.enum([
  'sunny',
  'partly_cloudy',
  'cloudy',
  'fog',
  'drizzle',
  'rain',
  'snow',
  'thunderstorm',
]);
export type Sky = z.infer<typeof Sky>;

/** One tile in the weather strip: an hour of the ride, or a sunrise or sunset within it. */
export const WeatherTile = z.discriminatedUnion('type', [
  z.object({
    night: z.boolean(),
    rainChance: z.number(),
    sky: Sky,
    temperature: z.number(),
    time: z.iso.datetime({ offset: true }),
    type: z.literal('hour'),
  }),
  z.object({ time: z.iso.datetime({ offset: true }), type: z.literal('sunrise') }),
  z.object({ time: z.iso.datetime({ offset: true }), type: z.literal('sunset') }),
]);
export type WeatherTile = z.infer<typeof WeatherTile>;

export const WindHour = z.object({
  compass: z.enum(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']),
  /** Where the wind comes from, in degrees. */
  from: z.number(),
  speed: z.number(),
  time: z.iso.datetime({ offset: true }),
});
export type WindHour = z.infer<typeof WindHour>;

/** Tailwind is positive and headwind negative, in km/h, at a distance in metres. */
export const WindEffect = z.object({ at: z.number(), cross: z.number(), effect: z.number() });
export type WindEffect = z.infer<typeof WindEffect>;

export const Forecast = z.object({
  tiles: z.array(WeatherTile),
  weatherText: z.string(),
  wind: z.array(WindHour),
  windEffect: z.array(WindEffect),
  windText: z.string(),
});
export type Forecast = z.infer<typeof Forecast>;

export const PrepareItem = z.object({
  /** Bottles for water, otherwise 1. */
  count: z.number().int(),
  kind: z.enum(['water', 'food', 'rain_jacket', 'no_rain_jacket', 'warm_layer', 'lights']),
  text: z.string(),
  title: z.string(),
});
export type PrepareItem = z.infer<typeof PrepareItem>;

export const Warning = z.object({
  from: z.number().nullable(),
  kind: z.enum([
    'sun',
    'construction',
    'cobblestones',
    'wind',
    'rain',
    'ice',
    'dark',
    'traffic',
    'blocked',
    'hazard',
  ]),
  text: z.string(),
  title: z.string(),
  to: z.number().nullable(),
});
export type Warning = z.infer<typeof Warning>;

export const Traffic = z.enum(['low', 'medium', 'high']);
export type Traffic = z.infer<typeof Traffic>;

export const SectionConditions = z.object({
  traffic: Traffic,
  trafficText: z.string(),
  trafficTitle: z.string(),
  weather: z.object({ sky: Sky, night: z.boolean(), title: z.string(), temperature: z.number() }).nullable(),
});
export type SectionConditions = z.infer<typeof SectionConditions>;

export const Conditions = z.object({
  /** `null` when the start is outside the range weather services forecast. */
  forecast: Forecast.nullable(),
  prepare: z.array(PrepareItem),
  /** One entry for each of the route's sections, in order. */
  sections: z.array(SectionConditions),
  startTime: z.iso.datetime({ offset: true }),
  warnings: z.array(Warning),
});
export type Conditions = z.infer<typeof Conditions>;

/** Above a ride with a clear sky: the sun itself, the shadow of a tree, house or hill, or no sun at all. */
export const Light = z.enum(['sun', 'shade', 'dark']);
export type Light = z.infer<typeof Light>;

export const LightSpan = z.object({ from: z.number(), kind: Light, to: z.number() });
export type LightSpan = z.infer<typeof LightSpan>;

export const RideLight = z.object({
  /** What there is more of in each part of the ride, for a map of all of it. */
  overview: z.array(LightSpan),
  /** Every shadow, for a closer look and to add up. */
  spans: z.array(LightSpan),
  startTime: z.iso.datetime({ offset: true }),
  text: z.string(),
});
export type RideLight = z.infer<typeof RideLight>;
