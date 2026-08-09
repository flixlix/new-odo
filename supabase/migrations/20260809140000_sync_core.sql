create extension if not exists "pgcrypto";

create table public.riders (
  id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.preferences (
  rider_id uuid primary key references public.riders (id) on delete cascade,
  default_mood text not null check (default_mood in ('Scenic', 'Quiet', 'Hills', 'Easy')),
  distance_mode text not null check (distance_mode in ('Short', 'Standard', 'Long', 'Auto')),
  bike_style text not null check (bike_style in ('Road', 'Gravel')),
  updated_at timestamptz not null default now()
);

create table public.connections (
  id uuid primary key default gen_random_uuid(),
  rider_id uuid not null references public.riders (id) on delete cascade,
  provider text not null check (provider in ('garmin')),
  status text not null check (status in ('connected', 'disconnected')),
  updated_at timestamptz not null default now(),
  unique (rider_id, provider)
);

create table public.routes (
  id uuid primary key default gen_random_uuid(),
  rider_id uuid not null references public.riders (id) on delete cascade,
  name text not null,
  favorite boolean not null default false,
  creation_kind text not null check (creation_kind in ('loop', 'custom')),
  start_latitude double precision not null,
  start_longitude double precision not null,
  mood text not null check (mood in ('Scenic', 'Quiet', 'Hills', 'Easy')),
  geometry_path text not null,
  last_exported_at timestamptz,
  last_export_kind text check (
    last_export_kind is null
    or last_export_kind in ('gpx', 'garmin_course', 'strava_guided')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index routes_rider_id_updated_at_idx
  on public.routes (rider_id, updated_at desc);

insert into storage.buckets (id, name, public)
values ('route-geometry', 'route-geometry', false)
on conflict (id) do nothing;

alter table public.riders enable row level security;
alter table public.riders force row level security;
alter table public.preferences enable row level security;
alter table public.preferences force row level security;
alter table public.connections enable row level security;
alter table public.connections force row level security;
alter table public.routes enable row level security;
alter table public.routes force row level security;
alter table storage.objects enable row level security;
alter table storage.objects force row level security;

create policy riders_select_own
  on public.riders for select
  to authenticated
  using (id = auth.uid());

create policy riders_insert_own
  on public.riders for insert
  to authenticated
  with check (id = auth.uid());

create policy preferences_select_own
  on public.preferences for select
  to authenticated
  using (rider_id = auth.uid());

create policy preferences_insert_own
  on public.preferences for insert
  to authenticated
  with check (rider_id = auth.uid());

create policy preferences_update_own
  on public.preferences for update
  to authenticated
  using (rider_id = auth.uid())
  with check (rider_id = auth.uid());

create policy connections_select_own
  on public.connections for select
  to authenticated
  using (rider_id = auth.uid());

create policy connections_insert_own
  on public.connections for insert
  to authenticated
  with check (rider_id = auth.uid());

create policy connections_update_own
  on public.connections for update
  to authenticated
  using (rider_id = auth.uid())
  with check (rider_id = auth.uid());

create policy connections_delete_own
  on public.connections for delete
  to authenticated
  using (rider_id = auth.uid());

create policy routes_select_own
  on public.routes for select
  to authenticated
  using (rider_id = auth.uid());

create policy routes_insert_own
  on public.routes for insert
  to authenticated
  with check (rider_id = auth.uid());

create policy routes_update_own
  on public.routes for update
  to authenticated
  using (rider_id = auth.uid())
  with check (rider_id = auth.uid());

create policy routes_delete_own
  on public.routes for delete
  to authenticated
  using (rider_id = auth.uid());

create policy route_geometry_select_own
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'route-geometry'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy route_geometry_insert_own
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'route-geometry'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy route_geometry_update_own
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'route-geometry'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'route-geometry'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy route_geometry_delete_own
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'route-geometry'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
