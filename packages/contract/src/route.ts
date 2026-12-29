import { z } from 'zod';

import { LatLon, Place, TrackPoint } from './geo.ts';
import { HexColor, RideWishes } from './profile.ts';

export const Terrain = z.enum(['asphalt', 'gravel', 'cobblestones', 'dirt', 'unknown']);
export type Terrain = z.infer<typeof Terrain>;

export const RoadType = z.enum(['cycleway', 'backroad', 'street', 'country_road', 'path']);
export type RoadType = z.infer<typeof RoadType>;

export const Difficulty = z.enum(['easy', 'moderate', 'demanding', 'hard', 'extreme']);
export type Difficulty = z.infer<typeof Difficulty>;

export const Steepness = z.enum(['light', 'medium', 'hard', 'extreme']);
export type Steepness = z.infer<typeof Steepness>;

const Span = z.object({ from: z.number(), to: z.number() });

/** A stretch of the route, `from` and `to` in metres from the start. */
export const TerrainSpan = Span.extend({ kind: Terrain });
export type TerrainSpan = z.infer<typeof TerrainSpan>;

export const RoadSpan = Span.extend({ kind: RoadType });
export type RoadSpan = z.infer<typeof RoadSpan>;

export const Climb = Span.extend({
  ascent: z.number(),
  /** Per cent. */
  averageGrade: z.number(),
  difficulty: Difficulty,
  maxGrade: z.number(),
  pieces: z.array(Span.extend({ steepness: Steepness, grade: z.number() })),
});
export type Climb = z.infer<typeof Climb>;

export const SectionKind = z.enum(['town', 'forest', 'water', 'climb', 'descent', 'flat', 'rolling']);
export type SectionKind = z.infer<typeof SectionKind>;

export const Section = Span.extend({
  /** Share of the section on roads shared with cars, 0 to 1. */
  carShare: z.number(),
  elevationSummary: z.string(),
  kind: SectionKind,
  name: z.string(),
});
export type Section = z.infer<typeof Section>;

export const StopKind = z.enum(['swim', 'cafe', 'viewpoint', 'water']);
export type StopKind = z.infer<typeof StopKind>;

export const StopPoint = Place.extend({ at: z.number(), kind: StopKind });
export type StopPoint = z.infer<typeof StopPoint>;

export const TurnKind = z.enum([
  'left',
  'right',
  'slight_left',
  'slight_right',
  'sharp_left',
  'sharp_right',
  'straight',
  'u_turn',
  'roundabout',
]);
export type TurnKind = z.infer<typeof TurnKind>;

/** Something to say while navigating, `at` in metres from the start. */
export const Turn = z.object({
  at: z.number(),
  /** Which exit of a roundabout to take. */
  exit: z.number().int().nullable(),
  kind: TurnKind,
});
export type Turn = z.infer<typeof Turn>;

/** A point that the rider set by hand, `at` in metres from the start. */
export const Waypoint = LatLon.extend({
  at: z.number().min(0),
  label: z.string().min(1).max(200).optional(),
  /** Put there by odo to hold the line, and not by the rider. */
  loose: z.boolean().optional(),
  stop: StopKind.optional(),
});
export type Waypoint = z.infer<typeof Waypoint>;

export const RouteSummary = z.object({
  ascent: z.number(),
  /** Kilometres per hour, for this rider. */
  averageSpeed: z.number(),
  color: HexColor,
  createdAt: z.iso.datetime({ offset: true }),
  descent: z.number(),
  difficulty: Difficulty,
  distance: z.number(),
  /** Seconds, for this rider. */
  duration: z.number(),
  id: z.uuid(),
  maxElevation: z.number(),
  minElevation: z.number(),
  name: z.string(),
  profileId: z.uuid().nullable(),
  profileName: z.string(),
  ridden: z.boolean(),
  saved: z.boolean(),
  /** Around sixty elevations, evenly spaced: enough for a tile. */
  sparkline: z.array(z.number()),
  startTime: z.iso.datetime({ offset: true }),
});
export type RouteSummary = z.infer<typeof RouteSummary>;

export const Route = RouteSummary.extend({
  climbs: z.array(Climb),
  roads: z.array(RoadSpan),
  sections: z.array(Section),
  shareId: z.string().nullable(),
  start: LatLon,
  /** The map service was silent, so nobody knows whether there is the stop that was asked for. */
  stopUnknown: z.boolean().optional(),
  stops: z.array(StopPoint),
  terrain: z.array(TerrainSpan),
  texts: z.object({ elevation: z.string(), terrain: z.string(), roads: z.string() }),
  track: z.array(TrackPoint).min(2),
  turns: z.array(Turn),
  /** Only for a route that was drawn by hand. */
  waypoints: z.array(Waypoint).optional(),
  wishes: RideWishes,
});
export type Route = z.infer<typeof Route>;

export const RouteUpdate = z
  .object({
    name: z.string().trim().min(1).max(80),
    saved: z.boolean(),
    startTime: z.iso.datetime({ offset: true }),
  })
  .partial();
export type RouteUpdate = z.infer<typeof RouteUpdate>;

/**
 * A route drawn on the map. Ways repeat a lot, so each kind comes once in `tags`,
 * and `runs` says how many pieces of the line in a row lie on which.
 */
export const DrawnInput = z.object({
  junctions: z.array(LatLon.extend({ exit: z.number().int().nullable() })).max(10_000),
  name: z.string().trim().min(1).max(80),
  points: z
    .array(z.tuple([z.number(), z.number(), z.number()]))
    .min(2)
    .max(60_000),
  /** The drawn route that this is a new version of. */
  replaces: z.uuid().nullable(),
  runs: z.array(z.tuple([z.number().int().min(0), z.number().int().min(1)])).max(60_000),
  startTime: z.iso.datetime({ offset: true }),
  tags: z.array(z.record(z.string().max(40), z.string().max(80))).max(5000),
  waypoints: z.array(Waypoint).min(2).max(300),
  wishes: RideWishes,
});
export type DrawnInput = z.infer<typeof DrawnInput>;

/** Places to join on the road by bike, without cycle paths where that is allowed. */
export const RoadInput = z.object({ places: z.array(LatLon).min(2).max(30), quiet: z.boolean() });
export type RoadInput = z.infer<typeof RoadInput>;

/** One line for each pair of neighbours. */
export const RoadLines = z.array(
  z.object({
    junctions: z.array(LatLon.extend({ exit: z.number().int().nullable() })),
    points: z.array(LatLon.extend({ elevation: z.number() })).min(1),
  }),
);
export type RoadLines = z.infer<typeof RoadLines>;

export const RerouteReason = z.enum(['rain', 'tired', 'blocked', 'off_route']);
export type RerouteReason = z.infer<typeof RerouteReason>;

export const RerouteInput = z.object({
  position: LatLon,
  reason: RerouteReason,
  /** Metres already ridden, so the new route can avoid the way back. */
  ridden: z.number().min(0),
  time: z.iso.datetime({ offset: true }),
});
export type RerouteInput = z.infer<typeof RerouteInput>;
