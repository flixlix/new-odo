create extension if not exists "pgcrypto";

create table public.riders (
  id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.preferences (
  rider_id uuid primary key references public.riders (id) on delete cascade,
  default_mood text not null check (default_mood in ('Scenic', 'Quiet', 'Hills', 'Easy')),
  distance_mode text not null check (distance_mode in ('Short', 'Standard', 'Long', 'Auto')),
  bike_style text not null check (bike_style in ('Road', 'Gravel')),
  updated_at timestamptz not null default now()
);

create table public.routes (
  id uuid primary key default gen_random_uuid(),
  rider_id uuid not null references public.riders (id) on delete cascade,
  name text not null,
  favorite boolean not null default false,
  creation_kind text not null check (creation_kind in ('loop', 'custom')),
  mood text not null check (mood in ('Scenic', 'Quiet', 'Hills', 'Easy')),
  bike_style text not null check (bike_style in ('Road', 'Gravel')),
  start_latitude double precision not null,
  start_longitude double precision not null,
  distance_meters integer not null,
  climb_meters integer not null,
  duration_seconds integer not null,
  geometry_object_path text not null,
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

create table public.connections (
  id uuid primary key default gen_random_uuid(),
  rider_id uuid not null references public.riders (id) on delete cascade,
  provider text not null check (provider in ('garmin')),
  status text not null check (status in ('inactive', 'active')),
  updated_at timestamptz not null default now(),
  unique (rider_id, provider)
);

insert into storage.buckets (id, name, public)
values ('route-geometry', 'route-geometry', false)
on conflict (id) do nothing;

alter table public.riders enable row level security;
alter table public.preferences enable row level security;
alter table public.routes enable row level security;
alter table public.connections enable row level security;

create policy "riders_select_own"
  on public.riders for select
  using (auth.uid() = id);

create policy "riders_insert_own"
  on public.riders for insert
  with check (auth.uid() = id);

create policy "riders_update_own"
  on public.riders for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "preferences_select_own"
  on public.preferences for select
  using (auth.uid() = rider_id);

create policy "preferences_insert_own"
  on public.preferences for insert
  with check (auth.uid() = rider_id);

create policy "preferences_update_own"
  on public.preferences for update
  using (auth.uid() = rider_id)
  with check (auth.uid() = rider_id);

create policy "routes_select_own"
  on public.routes for select
  using (auth.uid() = rider_id);

create policy "routes_insert_own"
  on public.routes for insert
  with check (auth.uid() = rider_id);

create policy "routes_update_own"
  on public.routes for update
  using (auth.uid() = rider_id)
  with check (auth.uid() = rider_id);

create policy "routes_delete_own"
  on public.routes for delete
  using (auth.uid() = rider_id);

create policy "connections_select_own"
  on public.connections for select
  using (auth.uid() = rider_id);

create policy "connections_insert_own"
  on public.connections for insert
  with check (auth.uid() = rider_id);

create policy "connections_update_own"
  on public.connections for update
  using (auth.uid() = rider_id)
  with check (auth.uid() = rider_id);

create policy "connections_delete_own"
  on public.connections for delete
  using (auth.uid() = rider_id);

create policy "route_geometry_select_own"
  on storage.objects for select
  using (
    bucket_id = 'route-geometry'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "route_geometry_insert_own"
  on storage.objects for insert
  with check (
    bucket_id = 'route-geometry'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "route_geometry_update_own"
  on storage.objects for update
  using (
    bucket_id = 'route-geometry'
    and auth.uid()::text = (storage.foldername(name))[1]
  )
  with check (
    bucket_id = 'route-geometry'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "route_geometry_delete_own"
  on storage.objects for delete
  using (
    bucket_id = 'route-geometry'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.riders (id) values (new.id);
  insert into public.preferences (
    rider_id,
    default_mood,
    distance_mode,
    bike_style
  ) values (
    new.id,
    'Scenic',
    'Auto',
    'Road'
  );
  insert into public.connections (rider_id, provider, status)
  values (new.id, 'garmin', 'inactive');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
