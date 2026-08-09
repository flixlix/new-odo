import type {
  AccountId,
  Connection,
  ConnectionProvider,
  ConnectionStatus,
  ExportKind,
  Mood,
  Preferences,
  RiderId,
  Route,
  RouteCreationKind,
  RouteId,
  Start,
} from "@odo-bike/domain";
import type { GeoJsonLineString } from "./geometry.js";

export type SyncedPreferences = Preferences & {
  riderId: RiderId;
  updatedAt: string;
};

export type SyncedRoute = Route & {
  geometryPath: string;
};

export type CreateRouteInput = {
  name: string;
  creationKind: RouteCreationKind;
  start: Start;
  mood: Mood;
  favorite?: boolean;
  geometry: GeoJsonLineString;
  lastExportedAt?: string | null;
  lastExportKind?: ExportKind | null;
};

export type UpdateRouteInput = {
  name?: string;
  favorite?: boolean;
  lastExportedAt?: string | null;
  lastExportKind?: ExportKind | null;
};

export type UpsertConnectionInput = {
  provider: ConnectionProvider;
  status: ConnectionStatus;
};

export const syncContractNotes = {
  freshness:
    "Clients pull Preferences, Connections, and Routes on focus (foreground/resume). v1 does not require realtime.",
  conflict:
    "Last-write-wins per Preferences row and per Route row, using updatedAt as the write clock. Clients replace local state with the pulled row when the server updatedAt is newer or equal after their own write ack.",
  geometry:
    "Route metadata lives in Postgres; full LineString geometry lives in private Storage at geometryPath.",
  previews: "Previews stay device-local and are never written through RiderSyncStore.",
  accountRider:
    "Account is auth.users; Rider is public.riders with the same id (1:1). ensureRider returns both ids equal.",
  export:
    "Every Export persists an odo Route first (create from Preview or reuse library), then emits GPX. Connection is never required for GPX. lastExportedAt / lastExportKind=gpx are written after the artifact is built; cancel/fail after persist must not delete the Route.",
  migrate:
    "iOS try-before keeps Preferences and saved Routes on-device. On first Account signup, clients migrate that local state through RiderSyncStore; no anonymous cloud sync.",
} as const;

export type RiderSyncStore = {
  ensureRider(): Promise<{ riderId: RiderId; accountId: AccountId }>;
  getPreferences(): Promise<SyncedPreferences>;
  upsertPreferences(preferences: Preferences): Promise<SyncedPreferences>;
  listRoutes(): Promise<SyncedRoute[]>;
  createRoute(input: CreateRouteInput): Promise<SyncedRoute>;
  updateRoute(routeId: RouteId, input: UpdateRouteInput): Promise<SyncedRoute>;
  deleteRoute(routeId: RouteId): Promise<void>;
  getRouteGeometry(routeId: RouteId): Promise<GeoJsonLineString>;
  listConnections(): Promise<Connection[]>;
  upsertConnection(input: UpsertConnectionInput): Promise<Connection>;
  deleteConnection(provider: ConnectionProvider): Promise<void>;
};
