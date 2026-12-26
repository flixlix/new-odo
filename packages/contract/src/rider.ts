import { z } from 'zod';

import { Place } from './geo.ts';

export const RiderLevel = z.enum(['beginner', 'intermediate', 'advanced', 'expert']);
export type RiderLevel = z.infer<typeof RiderLevel>;

export const Bike = z.enum(['road', 'gravel', 'mountain', 'city', 'ebike']);
export type Bike = z.infer<typeof Bike>;

export const Priority = z.enum(['nature', 'flow', 'viewpoints', 'cafes', 'challenge', 'safety']);
export type Priority = z.infer<typeof Priority>;

export const Avoidance = z.enum(['traffic', 'climbs', 'gravel', 'cobblestones', 'headwind']);
export type Avoidance = z.infer<typeof Avoidance>;

/**
 * What post-ride feedback has taught odo about a rider. Every value multiplies
 * or shifts a model default, so 1 / 0 means "nothing learned yet".
 */
export const Calibration = z.object({
  /** Above 1: rides feel easier than predicted. */
  capacity: z.number().min(0.5).max(2),
  rides: z.number().int().min(0),
  /** Above 1: the rider is faster than their level suggests. */
  speed: z.number().min(0.6).max(1.6),
  /** -1 (avoid traffic at all cost) to 0 (no signal). */
  trafficTolerance: z.number().min(-1).max(0),
  /** -1 (prefers tarmac) to 1 (prefers unpaved). */
  unpavedTaste: z.number().min(-1).max(1),
});
export type Calibration = z.infer<typeof Calibration>;

/** In km/h. */
export const SPEED_RANGE = { max: 45, min: 8 } as const;

export const Rider = z.object({
  avoid: z.array(Avoidance),
  /** What the rider says they usually average, or `null` to let odo work it out from level and bike. */
  averageSpeed: z.number().min(SPEED_RANGE.min).max(SPEED_RANGE.max).nullable(),
  bike: Bike,
  calibration: Calibration,
  email: z.string(),
  home: Place.nullable(),
  id: z.string(),
  level: RiderLevel,
  name: z.string(),
  onboarded: z.boolean(),
  priorities: z.array(Priority),
  usualMinutes: z.number().int().min(20).max(720),
});
export type Rider = z.infer<typeof Rider>;

export const RiderUpdate = Rider.pick({
  averageSpeed: true,
  avoid: true,
  bike: true,
  home: true,
  level: true,
  name: true,
  priorities: true,
  usualMinutes: true,
}).partial();
export type RiderUpdate = z.infer<typeof RiderUpdate>;

export const Onboarding = Rider.pick({
  avoid: true,
  bike: true,
  home: true,
  level: true,
  priorities: true,
  usualMinutes: true,
}).extend({ averageSpeed: Rider.shape.averageSpeed.default(null) });
export type Onboarding = z.infer<typeof Onboarding>;
