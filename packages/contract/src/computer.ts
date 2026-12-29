import { z } from 'zod';

/** The bike computer of a rider, which odo reaches through their account at Ride with GPS. */
export const BikeComputer = z.object({
  /** Whether every ride goes there as soon as it is saved. */
  automatic: z.boolean(),
  connected: z.boolean(),
  /** Where the rider allows odo to send rides, or `null` if this server has no access to Ride with GPS. */
  connectUrl: z.url().nullable(),
});
export type BikeComputer = z.infer<typeof BikeComputer>;

export const ComputerConnection = z.object({
  code: z.string().min(1).max(2000),
  /** The page that the rider came back to. Ride with GPS wants to hear it again. */
  redirectUri: z.url().max(500),
});
export type ComputerConnection = z.infer<typeof ComputerConnection>;

export const ComputerUpdate = BikeComputer.pick({ automatic: true });
export type ComputerUpdate = z.infer<typeof ComputerUpdate>;

/** How far a ride got on its way to the bike computer. */
export const Delivery = z.object({ state: z.enum(['none', 'sending', 'sent', 'failed']) });
export type Delivery = z.infer<typeof Delivery>;
