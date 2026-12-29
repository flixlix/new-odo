import { z } from 'zod';

import { LatLon } from './geo.ts';
import { Bike } from './rider.ts';

export const Elevation = z.enum(['flat', 'rolling', 'hilly', 'max']);
export type Elevation = z.infer<typeof Elevation>;

export const Direction = z.enum(['any', 'n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']);
export type Direction = z.infer<typeof Direction>;

export const SurfacePreference = z.enum(['paved', 'mixed', 'unpaved']);
export type SurfacePreference = z.infer<typeof SurfacePreference>;

export const Stop = z.enum(['none', 'swim', 'cafe', 'viewpoint', 'water']);
export type Stop = z.infer<typeof Stop>;

/** The length of a ride, in the unit the rider thinks in. */
export const RideLength = z.discriminatedUnion('by', [
  z.object({ by: z.literal('distance'), km: z.number().min(5).max(300) }),
  z.object({ by: z.literal('duration'), minutes: z.number().int().min(20).max(900) }),
]);
export type RideLength = z.infer<typeof RideLength>;

export const RideWishes = z.object({
  /** `null` rides the bike set in the rider's own settings. */
  bike: Bike.nullable(),
  direction: Direction,
  elevation: Elevation,
  length: RideLength,
  /** For road bikes: the road rather than the cycle path beside it, unless that one is compulsory. */
  preferRoad: z.boolean().optional(),
  quiet: z.boolean(),
  stop: Stop,
  surface: SurfacePreference,
});
export type RideWishes = z.infer<typeof RideWishes>;

/** When a profile is the natural first suggestion. Days: 0 is Sunday. */
export const Moment = z.object({
  days: z.array(z.number().int().min(0).max(6)).min(1),
  fromHour: z.number().int().min(0).max(23),
  toHour: z.number().int().min(1).max(24),
});
export type Moment = z.infer<typeof Moment>;

export const HexColor = z.string().regex(/^#[\da-f]{6}$/iu);

export const RouteProfile = z.object({
  color: HexColor,
  id: z.uuid(),
  moment: Moment.nullable(),
  name: z.string().trim().min(1).max(40),
  position: z.number().int().min(0),
  wishes: RideWishes,
});
export type RouteProfile = z.infer<typeof RouteProfile>;

export const RouteProfileInput = RouteProfile.omit({ id: true, position: true });
export type RouteProfileInput = z.infer<typeof RouteProfileInput>;

export const GenerateInput = z.object({
  profileId: z.uuid().nullable(),
  start: LatLon,
  startTime: z.iso.datetime({ offset: true }),
  wishes: RideWishes,
});
export type GenerateInput = z.infer<typeof GenerateInput>;

export const SuggestInput = z.object({
  /** Skips today's stored suggestion and generates another one. */
  refresh: z.boolean(),
  start: LatLon,
  startTime: z.iso.datetime({ offset: true }),
});
export type SuggestInput = z.infer<typeof SuggestInput>;
