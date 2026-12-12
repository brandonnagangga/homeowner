-- Requirement Revision Migration:
-- 1. Add 'homeowner' role, approval_status, and homeowner_id link on profiles
-- 2. Add non-restrictive location detection & distance (km) columns to operational & historical logs
-- 3. Add homeowner ownership Row Level Security policies

-- Update profiles table for homeowner role & administrator approval
alter table public.profiles
  drop constraint if exists profiles_role_check;

alter table public.profiles
  add constraint profiles_role_check check (role in ('admin', 'staff', 'homeowner'));

alter table public.profiles
  add column if not exists approval_status text not null default 'approved'
    check (approval_status in ('pending', 'approved', 'rejected')),
  add column if not exists homeowner_id uuid references public.homeowners(id) on delete set null,
  add column if not exists requested_building_no text,
  add column if not exists requested_unit_no text,
  add column if not exists approved_by uuid references public.profiles(id) on delete set null,
  add column if not exists approved_at timestamptz;

create index if not exists idx_profiles_approval_status on public.profiles(approval_status);
create index if not exists idx_profiles_homeowner_id on public.profiles(homeowner_id);

-- Invitation-based homeowner registration (unique, single-use, expiring codes)
create table if not exists public.homeowner_invitations (
  id uuid primary key default gen_random_uuid(),
  invitation_code text not null unique,
  homeowner_id uuid references public.homeowners(id) on delete cascade,
  unit_id uuid references public.units(id) on delete restrict,
  homeowner_full_name text not null,
  building_no text not null,
  unit_no text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by_email text,
  status text not null default 'active' check (status in ('active', 'used', 'expired', 'revoked')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.homeowner_invitations enable row level security;
create policy "homeowner_invitations_admin_all" on public.homeowner_invitations
  for all using (public.is_active_admin()) with check (public.is_active_admin());

-- Add separate check-in and check-out location & distance (km) fields to resident_logs
alter table public.resident_logs
  add column if not exists check_in_latitude double precision,
  add column if not exists check_in_longitude double precision,
  add column if not exists check_in_distance_km double precision,
  add column if not exists check_in_accuracy_meters double precision,
  add column if not exists check_in_location_availability text not null default 'unavailable'
    check (check_in_location_availability in ('available', 'unavailable')),
  add column if not exists check_out_latitude double precision,
  add column if not exists check_out_longitude double precision,
  add column if not exists check_out_distance_km double precision,
  add column if not exists check_out_accuracy_meters double precision,
  add column if not exists check_out_location_availability text
    check (check_out_location_availability is null or check_out_location_availability in ('available', 'unavailable')),
  add column if not exists snapshot_reference_location text;

-- Add separate check-in and check-out location & distance (km) fields to guest_logs
alter table public.guest_logs
  add column if not exists check_in_latitude double precision,
  add column if not exists check_in_longitude double precision,
  add column if not exists check_in_distance_km double precision,
  add column if not exists check_in_accuracy_meters double precision,
  add column if not exists check_in_location_availability text not null default 'unavailable'
    check (check_in_location_availability in ('available', 'unavailable')),
  add column if not exists check_out_latitude double precision,
  add column if not exists check_out_longitude double precision,
  add column if not exists check_out_distance_km double precision,
  add column if not exists check_out_accuracy_meters double precision,
  add column if not exists check_out_location_availability text
    check (check_out_location_availability is null or check_out_location_availability in ('available', 'unavailable')),
  add column if not exists snapshot_reference_location text;

-- Add preserved historical location & distance fields to historical_resident_logs
alter table public.historical_resident_logs
  add column if not exists check_in_latitude double precision,
  add column if not exists check_in_longitude double precision,
  add column if not exists check_in_distance_km double precision,
  add column if not exists check_in_accuracy_meters double precision,
  add column if not exists check_in_location_availability text not null default 'unavailable',
  add column if not exists check_out_latitude double precision,
  add column if not exists check_out_longitude double precision,
  add column if not exists check_out_distance_km double precision,
  add column if not exists check_out_accuracy_meters double precision,
  add column if not exists check_out_location_availability text not null default 'unavailable',
  add column if not exists original_reference_location text;

-- Add preserved historical location & distance fields to historical_guest_logs
alter table public.historical_guest_logs
  add column if not exists check_in_latitude double precision,
  add column if not exists check_in_longitude double precision,
  add column if not exists check_in_distance_km double precision,
  add column if not exists check_in_accuracy_meters double precision,
  add column if not exists check_in_location_availability text not null default 'unavailable',
  add column if not exists check_out_latitude double precision,
  add column if not exists check_out_longitude double precision,
  add column if not exists check_out_distance_km double precision,
  add column if not exists check_out_accuracy_meters double precision,
  add column if not exists check_out_location_availability text not null default 'unavailable',
  add column if not exists original_reference_location text;

-- Helper function for approved homeowner ownership checks
create or replace function public.current_approved_homeowner_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select homeowner_id
  from public.profiles
  where id = auth.uid()
    and role = 'homeowner'
    and is_active = true
    and approval_status = 'approved'
  limit 1;
$$;

-- Homeowner RLS policies (strictly scoped to the authenticated homeowner's own records)
create policy "homeowners_select_own" on public.homeowners
  for select using (id = public.current_approved_homeowner_id());

create policy "residents_select_own_homeowner" on public.residents
  for select using (homeowner_id = public.current_approved_homeowner_id());

create policy "residents_insert_own_homeowner" on public.residents
  for insert with check (homeowner_id = public.current_approved_homeowner_id());

create policy "residents_update_own_homeowner" on public.residents
  for update using (homeowner_id = public.current_approved_homeowner_id())
  with check (homeowner_id = public.current_approved_homeowner_id());

create policy "guest_visits_own_homeowner" on public.guest_visits
  for all using (
    exists (
      select 1 from public.residents r
      where r.id = guest_visits.host_resident_id
        and r.homeowner_id = public.current_approved_homeowner_id()
    )
  )
  with check (
    exists (
      select 1 from public.residents r
      where r.id = guest_visits.host_resident_id
        and r.homeowner_id = public.current_approved_homeowner_id()
    )
  );

create policy "resident_logs_own_homeowner" on public.resident_logs
  for all using (
    exists (
      select 1 from public.residents r
      where r.id = resident_logs.resident_id
        and r.homeowner_id = public.current_approved_homeowner_id()
    )
  )
  with check (
    exists (
      select 1 from public.residents r
      where r.id = resident_logs.resident_id
        and r.homeowner_id = public.current_approved_homeowner_id()
    )
  );

create policy "guest_logs_own_homeowner" on public.guest_logs
  for select using (
    exists (
      select 1 from public.residents r
      where r.id = guest_logs.host_resident_id
        and r.homeowner_id = public.current_approved_homeowner_id()
    )
  );

create policy "locations_select_approved_homeowner" on public.locations
  for select using (public.current_approved_homeowner_id() is not null);
