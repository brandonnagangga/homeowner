-- Phase 2: Row Level Security (RLS) Policies
-- Protects all tables so unauthenticated requests cannot read or modify private data.
-- Active administrators have full management permissions; active staff have operational permissions only.

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.profiles
  where id = auth.uid()
    and is_active = true
  limit 1;
$$;

create or replace function public.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_user_role() = 'admin';
$$;

create or replace function public.is_active_staff_or_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_user_role() in ('admin', 'staff');
$$;

-- Enable RLS on all tables
alter table public.profiles enable row level security;
alter table public.buildings enable row level security;
alter table public.units enable row level security;
alter table public.homeowners enable row level security;
alter table public.unit_owners enable row level security;
alter table public.residents enable row level security;
alter table public.emergency_contacts enable row level security;
alter table public.resident_qr_codes enable row level security;
alter table public.guests enable row level security;
alter table public.guest_visits enable row level security;
alter table public.guest_qr_codes enable row level security;
alter table public.locations enable row level security;
alter table public.location_qr_challenges enable row level security;
alter table public.resident_logs enable row level security;
alter table public.guest_logs enable row level security;
alter table public.historical_resident_logs enable row level security;
alter table public.historical_guest_logs enable row level security;
alter table public.export_batches enable row level security;
alter table public.import_batches enable row level security;
alter table public.daily_summaries enable row level security;
alter table public.audit_logs enable row level security;
alter table public.settings enable row level security;

-- profiles: users can read own profile; admins can manage all profiles
create policy "profiles_select_self_or_admin" on public.profiles
  for select using (id = auth.uid() or public.is_active_admin());
create policy "profiles_admin_all" on public.profiles
  for all using (public.is_active_admin()) with check (public.is_active_admin());

-- buildings, units, homeowners, unit_owners: staff/admin can read; only admin can write
create policy "buildings_select_staff" on public.buildings
  for select using (public.is_active_staff_or_admin());
create policy "buildings_admin_write" on public.buildings
  for all using (public.is_active_admin()) with check (public.is_active_admin());

create policy "units_select_staff" on public.units
  for select using (public.is_active_staff_or_admin());
create policy "units_admin_write" on public.units
  for all using (public.is_active_admin()) with check (public.is_active_admin());

create policy "homeowners_select_staff" on public.homeowners
  for select using (public.is_active_staff_or_admin());
create policy "homeowners_admin_write" on public.homeowners
  for all using (public.is_active_admin()) with check (public.is_active_admin());

create policy "unit_owners_select_staff" on public.unit_owners
  for select using (public.is_active_staff_or_admin());
create policy "unit_owners_admin_write" on public.unit_owners
  for all using (public.is_active_admin()) with check (public.is_active_admin());

-- residents: staff/admin can read (sensitive fields further filtered on server); only admin writes
create policy "residents_select_staff" on public.residents
  for select using (public.is_active_staff_or_admin());
create policy "residents_admin_write" on public.residents
  for all using (public.is_active_admin()) with check (public.is_active_admin());

-- emergency_contacts: restricted to administrators
create policy "emergency_contacts_admin_all" on public.emergency_contacts
  for all using (public.is_active_admin()) with check (public.is_active_admin());

-- resident_qr_codes: staff/admin can read; only admin writes/replaces
create policy "resident_qr_select_staff" on public.resident_qr_codes
  for select using (public.is_active_staff_or_admin());
create policy "resident_qr_admin_write" on public.resident_qr_codes
  for all using (public.is_active_admin()) with check (public.is_active_admin());

-- guests, guest_visits, guest_qr_codes: staff and admin can read and manage visits
create policy "guests_staff_all" on public.guests
  for all using (public.is_active_staff_or_admin()) with check (public.is_active_staff_or_admin());

create policy "guest_visits_staff_all" on public.guest_visits
  for all using (public.is_active_staff_or_admin()) with check (public.is_active_staff_or_admin());

create policy "guest_qr_codes_staff_all" on public.guest_qr_codes
  for all using (public.is_active_staff_or_admin()) with check (public.is_active_staff_or_admin());

-- locations & location_qr_challenges: staff can read; admin configures locations
create policy "locations_select_staff" on public.locations
  for select using (public.is_active_staff_or_admin());
create policy "locations_admin_write" on public.locations
  for all using (public.is_active_admin()) with check (public.is_active_admin());

create policy "location_challenges_select_staff" on public.location_qr_challenges
  for select using (public.is_active_staff_or_admin());
create policy "location_challenges_admin_write" on public.location_qr_challenges
  for all using (public.is_active_admin()) with check (public.is_active_admin());

-- resident_logs & guest_logs: staff can read/insert/update checkout; only admin can delete exported records
create policy "resident_logs_select_staff" on public.resident_logs
  for select using (public.is_active_staff_or_admin());
create policy "resident_logs_insert_staff" on public.resident_logs
  for insert with check (public.is_active_staff_or_admin());
create policy "resident_logs_update_staff" on public.resident_logs
  for update using (public.is_active_staff_or_admin()) with check (public.is_active_staff_or_admin());
create policy "resident_logs_delete_admin" on public.resident_logs
  for delete using (public.is_active_admin());

create policy "guest_logs_select_staff" on public.guest_logs
  for select using (public.is_active_staff_or_admin());
create policy "guest_logs_insert_staff" on public.guest_logs
  for insert with check (public.is_active_staff_or_admin());
create policy "guest_logs_update_staff" on public.guest_logs
  for update using (public.is_active_staff_or_admin()) with check (public.is_active_staff_or_admin());
create policy "guest_logs_delete_admin" on public.guest_logs
  for delete using (public.is_active_admin());

-- historical logs, export_batches, import_batches, audit_logs, settings: admin only
create policy "hist_resident_logs_admin_all" on public.historical_resident_logs
  for all using (public.is_active_admin()) with check (public.is_active_admin());

create policy "hist_guest_logs_admin_all" on public.historical_guest_logs
  for all using (public.is_active_admin()) with check (public.is_active_admin());

create policy "export_batches_admin_all" on public.export_batches
  for all using (public.is_active_admin()) with check (public.is_active_admin());

create policy "import_batches_admin_all" on public.import_batches
  for all using (public.is_active_admin()) with check (public.is_active_admin());

create policy "daily_summaries_select_staff" on public.daily_summaries
  for select using (public.is_active_staff_or_admin());
create policy "daily_summaries_staff_write" on public.daily_summaries
  for insert with check (public.is_active_staff_or_admin());
create policy "daily_summaries_staff_update" on public.daily_summaries
  for update using (public.is_active_staff_or_admin()) with check (public.is_active_staff_or_admin());

create policy "audit_logs_select_admin" on public.audit_logs
  for select using (public.is_active_admin());
create policy "audit_logs_insert_staff" on public.audit_logs
  for insert with check (public.is_active_staff_or_admin());

create policy "settings_select_staff" on public.settings
  for select using (public.is_active_staff_or_admin());
create policy "settings_admin_write" on public.settings
  for all using (public.is_active_admin()) with check (public.is_active_admin());
