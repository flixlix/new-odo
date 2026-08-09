import type {
  BikeStyle,
  DistanceMode,
  ExportKind,
  Mood,
  Preferences,
  RouteCreationKind,
  Start,
} from "@odo-bike/domain";
import type {
  GeoJsonLineString,
  PreferencesRow,
  RouteRow,
  SaveRouteFromPreviewRequest,
} from "./types.js";

export type PreferencesDbRow = {
  rider_id: string;
  default_mood: Mood;
  distance_mode: DistanceMode;
  bike_style: BikeStyle;
  updated_at: string;
};

export type RouteDbRow = {
  id: string;
  rider_id: string;
  name: string;
  favorite: boolean;
  creation_kind: RouteCreationKind;
  mood: Mood;
  bike_style: BikeStyle;
  start_latitude: number;
  start_longitude: number;
  distance_meters: number;
  climb_meters: number;
  duration_seconds: number;
  geometry_object_path: string;
  last_exported_at: string | null;
  last_export_kind: ExportKind | null;
  created_at: string;
  updated_at: string;
};

export function preferencesFromDb(row: PreferencesDbRow): PreferencesRow {
  return {
    riderId: row.rider_id,
    defaultMood: row.default_mood,
    distanceMode: row.distance_mode,
    bikeStyle: row.bike_style,
    updatedAt: row.updated_at,
  };
}

export function preferencesToDb(preferences: Preferences) {
  return {
    default_mood: preferences.defaultMood,
    distance_mode: preferences.distanceMode,
    bike_style: preferences.bikeStyle,
    updated_at: new Date().toISOString(),
  };
}

export function routeFromDb(row: RouteDbRow): RouteRow {
  return {
    id: row.id,
    riderId: row.rider_id,
    name: row.name,
    favorite: row.favorite,
    creationKind: row.creation_kind,
    mood: row.mood,
    bikeStyle: row.bike_style,
    start: {
      latitude: row.start_latitude,
      longitude: row.start_longitude,
    },
    distanceMeters: row.distance_meters,
    climbMeters: row.climb_meters,
    durationSeconds: row.duration_seconds,
    geometryObjectPath: row.geometry_object_path,
    lastExportedAt: row.last_exported_at ?? undefined,
    lastExportKind: row.last_export_kind ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function routeInsertFromPreview(
  riderId: string,
  request: SaveRouteFromPreviewRequest,
  geometryObjectPath: string,
) {
  const now = new Date().toISOString();
  return {
    rider_id: riderId,
    name: request.name,
    favorite: false,
    creation_kind: request.creationKind,
    mood: request.mood,
    bike_style: request.bikeStyle,
    start_latitude: request.start.latitude,
    start_longitude: request.start.longitude,
    distance_meters: request.distanceMeters,
    climb_meters: request.climbMeters,
    duration_seconds: request.durationSeconds,
    geometry_object_path: geometryObjectPath,
    created_at: now,
    updated_at: now,
  };
}

export function geometryObjectPathFor(riderId: string, routeId: string): string {
  return `${riderId}/${routeId}.json`;
}

export type GeometryPayload = {
  geometry: GeoJsonLineString;
  elevation: number[];
  start: Start;
};

export function serializeGeometryPayload(payload: GeometryPayload): string {
  return JSON.stringify(payload);
}

export function parseGeometryPayload(raw: string): GeometryPayload {
  return JSON.parse(raw) as GeometryPayload;
}

export function applyExportStatus(
  route: RouteRow,
  kind: ExportKind,
  at = new Date().toISOString(),
): RouteRow {
  return {
    ...route,
    lastExportKind: kind,
    lastExportedAt: at,
    updatedAt: at,
  };
}
