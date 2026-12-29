import { z } from 'zod';

import { ApiError } from './community.ts';
import { TrackPoint } from './geo.ts';
import { Route } from './route.ts';

/** Why odo tries this loop: how it differs from the best one so far. */
export const TryReason = z.enum(['first', 'longer', 'shorter', 'other']);
export type TryReason = z.infer<typeof TryReason>;

/** What odo is doing while it looks for a ride. */
export const SearchStep = z.discriminatedUnion('step', [
  z.object({
    /** Metres of the loop that turned out too long or too short, if that is the reason. */
    last: z.number().nullable(),
    reason: TryReason,
    step: z.literal('try'),
    /** The name of the place that the loop leads to. */
    stop: z.string().nullable(),
  }),
  /** A loop that exists, if not yet the best one. Thinned out, as it is only there to be looked at. */
  z.object({ distance: z.number(), step: z.literal('loop'), track: z.array(TrackPoint).min(2) }),
  /** The search is over, and the ride only needs a name. */
  z.object({ step: z.literal('found') }),
]);
export type SearchStep = z.infer<typeof SearchStep>;

/** A line of the answer to a client that wants to watch the search. The last one is the ride or the failure. */
export const SearchNews = z.discriminatedUnion('step', [
  ...SearchStep.options,
  z.object({ route: Route, step: z.literal('done') }),
  ApiError.extend({ step: z.literal('failed') }),
]);
export type SearchNews = z.infer<typeof SearchNews>;

/** What such a client accepts: JSON, one value per line, as it happens. */
export const SEARCH_NEWS = 'application/x-ndjson';
