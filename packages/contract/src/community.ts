import { z } from 'zod';

import { LatLon, Place } from './geo.ts';

export const Photo = z.object({
  /** Metres from the start of the route. */
  at: z.number(),
  credit: z.string(),
  creditUrl: z.string().nullable(),
  id: z.string(),
  source: z.enum(['rider', 'wikimedia']),
  url: z.string(),
});
export type Photo = z.infer<typeof Photo>;

export const PhotoInput = LatLon.extend({
  /** Base64. Clients shrink photos to about 1600 pixels first, which also drops their metadata. */
  data: z.base64().max(2_100_000),
  mime: z.enum(['image/jpeg', 'image/webp']),
});
export type PhotoInput = z.infer<typeof PhotoInput>;

export const HazardKind = z.enum(['construction', 'blocked', 'hazard']);
export type HazardKind = z.infer<typeof HazardKind>;

export const HazardInput = LatLon.extend({ kind: HazardKind, note: z.string().trim().max(200) });
export type HazardInput = z.infer<typeof HazardInput>;

export const FeedbackTag = z.enum(['scenery', 'quiet', 'surface', 'climbs', 'stops', 'flow']);
export type FeedbackTag = z.infer<typeof FeedbackTag>;

export const FeedbackInput = z.object({
  disliked: z.array(FeedbackTag),
  /** -2 is far too easy and 2 far too hard. */
  effort: z.number().int().min(-2).max(2),
  enjoyment: z.number().int().min(1).max(5),
  liked: z.array(FeedbackTag),
  minutes: z.number().int().min(1).max(2000).nullable(),
  note: z.string().trim().max(1000),
  routeId: z.uuid(),
});
export type FeedbackInput = z.infer<typeof FeedbackInput>;

export const PlaceResults = z.array(Place);
export type PlaceResults = z.infer<typeof PlaceResults>;

export const ApiError = z.object({
  error: z.object({
    code: z.enum(['invalid', 'unauthorized', 'not_found', 'no_route', 'upstream', 'too_many', 'internal']),
    message: z.string(),
  }),
});
export type ApiError = z.infer<typeof ApiError>;
export type ApiErrorCode = ApiError['error']['code'];
