import { z } from 'zod';

export const LatLon = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});
export type LatLon = z.infer<typeof LatLon>;

export const Place = LatLon.extend({ label: z.string().min(1).max(200) });
export type Place = z.infer<typeof Place>;

/** `[longitude, latitude, elevation in metres, distance from start in metres]` */
export const TrackPoint = z.tuple([z.number(), z.number(), z.number(), z.number()]);
export type TrackPoint = z.infer<typeof TrackPoint>;
