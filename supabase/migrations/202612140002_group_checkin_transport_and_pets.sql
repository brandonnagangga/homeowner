-- Track B Migration: Group Check-In / Check-Out, Accompanying Pets, and Mode of Transport / Vehicle Snapshots
-- Non-destructive additive migration (preserves all existing logbook records).

-- 1. Group identifiers and transport/vehicle snapshot columns on resident_logs
-- Intentional denormalization: snapshot_check_in_vehicle_* and snapshot_check_out_vehicle_*
-- preserve original vehicle details even if the homeowner edits or removes the vehicle later.
alter table public.resident_logs
  add column if not exists check_in_group_id uuid,
  add column if not exists check_out_group_id uuid,
  add column if not exists check_in_transport_mode text
    check (
      check_in_transport_mode is null
      or check_in_transport_mode in ('registered_vehicle', 'public_transport', 'walking', 'other')
    ),
  add column if not exists check_in_transport_other text,
  add column if not exists check_in_vehicle_id uuid references public.homeowner_vehicles(id) on delete set null,
  add column if not exists snapshot_check_in_vehicle_name text,
  add column if not exists snapshot_check_in_vehicle_type text,
  add column if not exists snapshot_check_in_plate_number text,
  add column if not exists check_out_transport_mode text
    check (
      check_out_transport_mode is null
      or check_out_transport_mode in ('registered_vehicle', 'public_transport', 'walking', 'other')
    ),
  add column if not exists check_out_transport_other text,
  add column if not exists check_out_vehicle_id uuid references public.homeowner_vehicles(id) on delete set null,
  add column if not exists snapshot_check_out_vehicle_name text,
  add column if not exists snapshot_check_out_vehicle_type text,
  add column if not exists snapshot_check_out_plate_number text;

create index if not exists idx_resident_logs_check_in_group_id
  on public.resident_logs(check_in_group_id)
  where check_in_group_id is not null;

create index if not exists idx_resident_logs_check_out_group_id
  on public.resident_logs(check_out_group_id)
  where check_out_group_id is not null;

-- 2. Normalized join table for accompanying pets per resident_log event (1NF-3NF)
-- Intentional denormalization: snapshot_pet_name and snapshot_pet_type preserve history if pet is deleted.
create table if not exists public.resident_log_pets (
  id uuid primary key default gen_random_uuid(),
  resident_log_id uuid not null references public.resident_logs(id) on delete cascade,
  pet_id uuid references public.homeowner_pets(id) on delete set null,
  event_type text not null check (event_type in ('check_in', 'check_out')),
  snapshot_pet_name text not null,
  snapshot_pet_type text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_resident_log_pets_log_id
  on public.resident_log_pets(resident_log_id);

create unique index if not exists uq_resident_log_pets_event
  on public.resident_log_pets(resident_log_id, pet_id, event_type)
  where pet_id is not null;

alter table public.resident_log_pets enable row level security;

drop policy if exists resident_log_pets_admin_all on public.resident_log_pets;
create policy resident_log_pets_admin_all on public.resident_log_pets
  for all
  using (public.is_active_admin())
  with check (public.is_active_admin());

drop policy if exists resident_log_pets_staff_read_insert on public.resident_log_pets;
create policy resident_log_pets_staff_read_insert on public.resident_log_pets
  for select
  using (public.is_active_staff_or_admin());

drop policy if exists resident_log_pets_staff_insert on public.resident_log_pets;
create policy resident_log_pets_staff_insert on public.resident_log_pets
  for insert
  with check (public.is_active_staff_or_admin());

drop policy if exists resident_log_pets_homeowner_select on public.resident_log_pets;
create policy resident_log_pets_homeowner_select on public.resident_log_pets
  for select
  using (
    exists (
      select 1
      from public.resident_logs rl
      join public.residents r on r.id = rl.resident_id
      where rl.id = resident_log_pets.resident_log_id
        and r.homeowner_id = public.current_approved_homeowner_id()
    )
  );

drop policy if exists resident_log_pets_homeowner_insert on public.resident_log_pets;
create policy resident_log_pets_homeowner_insert on public.resident_log_pets
  for insert
  with check (
    exists (
      select 1
      from public.resident_logs rl
      join public.residents r on r.id = rl.resident_id
      where rl.id = resident_log_pets.resident_log_id
        and r.homeowner_id = public.current_approved_homeowner_id()
    )
  );

-- 3. Historical resident logs additive columns for Excel export & history import preservation
alter table public.historical_resident_logs
  add column if not exists check_in_group_id uuid,
  add column if not exists check_out_group_id uuid,
  add column if not exists check_in_transport_mode text,
  add column if not exists check_in_vehicle_summary text,
  add column if not exists check_out_transport_mode text,
  add column if not exists check_out_vehicle_summary text,
  add column if not exists accompanying_pets_summary text;
