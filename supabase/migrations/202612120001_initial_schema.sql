-- Phase 2: Initial Database Schema for Resident and Guest Check-In and Check-Out Monitoring System
-- Target: Supabase PostgreSQL 15+
-- Scope: Text and structured database values only. No photograph or document storage tables.

create extension if not exists "pgcrypto";

-- Shared updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 1. Administrative and Staff Profiles (linked 1:1 to Supabase Auth users)
-- Residents and guests are NEVER stored in auth.users or profiles.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  role text not null check (role in ('admin', 'staff')),
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 2. Buildings
create table public.buildings (
  id uuid primary key default gen_random_uuid(),
  building_code text not null unique,
  building_no text not null unique,
  building_name text,
  description text,
  status text not null default 'active' check (status in ('active', 'inactive', 'archived')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_buildings_updated_at
  before update on public.buildings
  for each row execute function public.set_updated_at();

-- 3. Units (unique unit_no per building)
create table public.units (
  id uuid primary key default gen_random_uuid(),
  unit_code text not null unique,
  building_id uuid not null references public.buildings(id) on delete restrict,
  unit_no text not null,
  status text not null default 'active' check (status in ('active', 'inactive', 'archived')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint uq_units_building_unit_no unique (building_id, unit_no)
);

create index idx_units_building_id on public.units(building_id);

create trigger trg_units_updated_at
  before update on public.units
  for each row execute function public.set_updated_at();

-- 4. Homeowners
create table public.homeowners (
  id uuid primary key default gen_random_uuid(),
  homeowner_code text not null unique,
  last_name text not null,
  first_name text not null,
  middle_name text,
  suffix text,
  mobile_number text,
  email text,
  status text not null default 'active' check (status in ('active', 'inactive', 'archived')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index idx_homeowners_name on public.homeowners(last_name, first_name);

create trigger trg_homeowners_updated_at
  before update on public.homeowners
  for each row execute function public.set_updated_at();

-- 5. Unit Owners (many-to-many with ownership history)
create table public.unit_owners (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.units(id) on delete restrict,
  homeowner_id uuid not null references public.homeowners(id) on delete restrict,
  ownership_start_date date not null default current_date,
  ownership_end_date date,
  is_current boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint chk_unit_owners_dates check (ownership_end_date is null or ownership_end_date >= ownership_start_date)
);

create index idx_unit_owners_unit_id on public.unit_owners(unit_id);
create index idx_unit_owners_homeowner_id on public.unit_owners(homeowner_id);
create unique index uq_unit_owners_current_pair
  on public.unit_owners(unit_id, homeowner_id)
  where is_current = true;

create trigger trg_unit_owners_updated_at
  before update on public.unit_owners
  for each row execute function public.set_updated_at();

-- 6. Residents (text and structured fields from the Resident Information Form only)
create table public.residents (
  id uuid primary key default gen_random_uuid(),
  resident_code text not null unique,
  unit_id uuid not null references public.units(id) on delete restrict,
  homeowner_id uuid not null references public.homeowners(id) on delete restrict,
  relationship_to_owner text not null,
  last_name text not null,
  first_name text not null,
  middle_name text,
  suffix text,
  date_of_birth date,
  gender text,
  civil_status text,
  mobile_number text,
  email text,
  company_name text,
  position text,
  work_address text,
  date_accomplished date,
  status text not null default 'active' check (status in ('active', 'inactive', 'archived')),
  registered_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index idx_residents_unit_id on public.residents(unit_id);
create index idx_residents_homeowner_id on public.residents(homeowner_id);
create index idx_residents_name on public.residents(last_name, first_name);
create index idx_residents_status on public.residents(status);

create trigger trg_residents_updated_at
  before update on public.residents
  for each row execute function public.set_updated_at();

-- 7. Emergency Contacts
create table public.emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  resident_id uuid not null references public.residents(id) on delete cascade,
  last_name text not null,
  first_name text not null,
  middle_name text,
  suffix text,
  contact_number text not null,
  relationship text not null,
  is_primary boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index idx_emergency_contacts_resident_id on public.emergency_contacts(resident_id);

create trigger trg_emergency_contacts_updated_at
  before update on public.emergency_contacts
  for each row execute function public.set_updated_at();

-- 8. Resident QR Codes (only one active QR credential per resident)
create table public.resident_qr_codes (
  id uuid primary key default gen_random_uuid(),
  resident_id uuid not null references public.residents(id) on delete restrict,
  token_hash text not null unique,
  token_prefix text not null,
  status text not null default 'active' check (status in ('active', 'revoked')),
  issued_by uuid references public.profiles(id) on delete set null,
  issued_at timestamptz not null default timezone('utc', now()),
  revoked_by uuid references public.profiles(id) on delete set null,
  revoked_at timestamptz,
  revocation_reason text
);

create index idx_resident_qr_codes_resident_id on public.resident_qr_codes(resident_id);
create unique index uq_resident_qr_codes_one_active
  on public.resident_qr_codes(resident_id)
  where status = 'active';

-- 9. Guests (master guest records; guests can visit multiple residents across separate visits)
create table public.guests (
  id uuid primary key default gen_random_uuid(),
  guest_code text not null unique,
  first_name text not null,
  middle_name text,
  last_name text not null,
  suffix text,
  mobile_number text,
  registered_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index idx_guests_name on public.guests(last_name, first_name);

create trigger trg_guests_updated_at
  before update on public.guests
  for each row execute function public.set_updated_at();

-- 10. Guest Visits (links guest to host resident and snapshots property info for history)
-- Intentional denormalization: snapshot_host_name, snapshot_building_no, snapshot_unit_no
-- preserve historical visit context even if a resident later moves units.
create table public.guest_visits (
  id uuid primary key default gen_random_uuid(),
  visit_code text not null unique,
  guest_id uuid not null references public.guests(id) on delete restrict,
  host_resident_id uuid not null references public.residents(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  snapshot_host_name text not null,
  snapshot_building_no text not null,
  snapshot_unit_no text not null,
  purpose_of_visit text not null check (
    purpose_of_visit in (
      'Family Visit',
      'Personal Visit',
      'Delivery',
      'Service or Maintenance',
      'Other'
    )
  ),
  purpose_notes text,
  expected_visit_date date not null,
  valid_from timestamptz not null,
  valid_until timestamptz not null,
  visit_status text not null default 'expected' check (
    visit_status in ('expected', 'checked_in', 'completed', 'expired', 'cancelled')
  ),
  registered_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint chk_guest_visits_validity check (valid_until > valid_from)
);

create index idx_guest_visits_guest_id on public.guest_visits(guest_id);
create index idx_guest_visits_host_resident_id on public.guest_visits(host_resident_id);
create index idx_guest_visits_unit_id on public.guest_visits(unit_id);
create index idx_guest_visits_status on public.guest_visits(visit_status);

create trigger trg_guest_visits_updated_at
  before update on public.guest_visits
  for each row execute function public.set_updated_at();

-- 11. Guest QR Codes (one active QR credential per guest visit)
create table public.guest_qr_codes (
  id uuid primary key default gen_random_uuid(),
  guest_visit_id uuid not null references public.guest_visits(id) on delete restrict,
  token_hash text not null unique,
  token_prefix text not null,
  status text not null default 'active' check (status in ('active', 'used', 'revoked', 'expired')),
  valid_from timestamptz not null,
  valid_until timestamptz not null,
  issued_by uuid references public.profiles(id) on delete set null,
  issued_at timestamptz not null default timezone('utc', now()),
  revoked_by uuid references public.profiles(id) on delete set null,
  revoked_at timestamptz,
  constraint chk_guest_qr_validity check (valid_until > valid_from)
);

create index idx_guest_qr_codes_visit_id on public.guest_qr_codes(guest_visit_id);
create unique index uq_guest_qr_codes_one_active
  on public.guest_qr_codes(guest_visit_id)
  where status = 'active';

-- 12. Authorized Scanning Locations
create table public.locations (
  id uuid primary key default gen_random_uuid(),
  location_code text not null unique,
  name text not null,
  description text,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  allowed_radius_meters integer not null default 50 check (allowed_radius_meters between 5 and 5000),
  allowed_transaction_type text not null default 'both' check (
    allowed_transaction_type in ('check_in', 'check_out', 'both')
  ),
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_locations_updated_at
  before update on public.locations
  for each row execute function public.set_updated_at();

-- 12b. Short-lived Location QR Challenges
create table public.location_qr_challenges (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete cascade,
  challenge_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default timezone('utc', now())
);

create index idx_location_qr_challenges_location_id on public.location_qr_challenges(location_id);
create index idx_location_qr_challenges_expires_at on public.location_qr_challenges(expires_at);

-- 13. Export Batches (declared before logs so logs can reference exported_batch_id)
create table public.export_batches (
  id uuid primary key default gen_random_uuid(),
  export_code text not null unique,
  start_date date not null,
  end_date date not null,
  scope text not null check (scope in ('resident', 'guest', 'both')),
  file_format text not null check (file_format in ('xlsx', 'csv')),
  file_name text not null,
  format_version text not null default '1.0',
  association_identifier text not null,
  resident_record_count integer not null default 0 check (resident_record_count >= 0),
  guest_record_count integer not null default 0 check (guest_record_count >= 0),
  deleted_record_count integer not null default 0 check (deleted_record_count >= 0),
  manifest_hash text not null,
  status text not null default 'exported' check (status in ('exported', 'deleted', 'failed')),
  exported_by uuid references public.profiles(id) on delete set null,
  deleted_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  constraint chk_export_batches_dates check (end_date >= start_date)
);

-- 14. Import Batches
create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  import_code text not null unique,
  original_export_code text not null,
  file_name text not null,
  imported_record_count integer not null default 0 check (imported_record_count >= 0),
  duplicate_record_count integer not null default 0 check (duplicate_record_count >= 0),
  invalid_record_count integer not null default 0 check (invalid_record_count >= 0),
  removed_record_count integer not null default 0 check (removed_record_count >= 0),
  status text not null default 'imported' check (status in ('imported', 'removed', 'failed')),
  imported_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

-- 15. Resident Logs (operational entry/exit records; prevents duplicate open records)
-- Intentional denormalization: snapshot_* columns preserve property/location names at scan time.
create table public.resident_logs (
  id uuid primary key default gen_random_uuid(),
  resident_id uuid not null references public.residents(id) on delete restrict,
  unit_id uuid references public.units(id) on delete set null,
  snapshot_resident_code text not null,
  snapshot_resident_name text not null,
  snapshot_building_no text not null,
  snapshot_unit_no text not null,
  check_in_at timestamptz not null,
  check_in_location_id uuid references public.locations(id) on delete set null,
  snapshot_check_in_location text not null,
  check_out_at timestamptz,
  check_out_location_id uuid references public.locations(id) on delete set null,
  snapshot_check_out_location text,
  duration_minutes integer check (duration_minutes is null or duration_minutes >= 0),
  entry_status text not null default 'checked_in' check (entry_status in ('checked_in', 'checked_out')),
  verification_method text not null check (
    verification_method in ('self_service_qr_gps', 'staff_scanner_qr', 'staff_manual')
  ),
  location_verification_status text not null default 'verified' check (
    location_verification_status in ('verified', 'staff_override', 'not_applicable')
  ),
  processed_by uuid references public.profiles(id) on delete set null,
  manual_reason text,
  correction_history jsonb not null default '[]'::jsonb,
  record_version integer not null default 1,
  exported_batch_id uuid references public.export_batches(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint chk_resident_logs_checkout_order check (check_out_at is null or check_out_at >= check_in_at)
);

create index idx_resident_logs_resident_id on public.resident_logs(resident_id);
create index idx_resident_logs_check_in_at on public.resident_logs(check_in_at desc);
create index idx_resident_logs_entry_status on public.resident_logs(entry_status);
create unique index uq_resident_logs_one_open
  on public.resident_logs(resident_id)
  where entry_status = 'checked_in' and check_out_at is null;

create trigger trg_resident_logs_updated_at
  before update on public.resident_logs
  for each row execute function public.set_updated_at();

-- 16. Guest Logs (operational entry/exit records; prevents duplicate open records per visit)
create table public.guest_logs (
  id uuid primary key default gen_random_uuid(),
  guest_visit_id uuid not null references public.guest_visits(id) on delete restrict,
  guest_id uuid not null references public.guests(id) on delete restrict,
  host_resident_id uuid not null references public.residents(id) on delete restrict,
  snapshot_guest_code text not null,
  snapshot_guest_name text not null,
  snapshot_host_resident_code text not null,
  snapshot_host_resident_name text not null,
  snapshot_building_no text not null,
  snapshot_unit_no text not null,
  snapshot_purpose_of_visit text not null,
  check_in_at timestamptz not null,
  check_in_location_id uuid references public.locations(id) on delete set null,
  snapshot_check_in_location text not null,
  check_out_at timestamptz,
  check_out_location_id uuid references public.locations(id) on delete set null,
  snapshot_check_out_location text,
  duration_minutes integer check (duration_minutes is null or duration_minutes >= 0),
  entry_status text not null default 'checked_in' check (entry_status in ('checked_in', 'checked_out')),
  verification_method text not null check (
    verification_method in ('self_service_qr_gps', 'staff_scanner_qr', 'staff_manual')
  ),
  location_verification_status text not null default 'verified' check (
    location_verification_status in ('verified', 'staff_override', 'not_applicable')
  ),
  processed_by uuid references public.profiles(id) on delete set null,
  manual_reason text,
  correction_history jsonb not null default '[]'::jsonb,
  record_version integer not null default 1,
  exported_batch_id uuid references public.export_batches(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint chk_guest_logs_checkout_order check (check_out_at is null or check_out_at >= check_in_at)
);

create index idx_guest_logs_visit_id on public.guest_logs(guest_visit_id);
create index idx_guest_logs_host_resident_id on public.guest_logs(host_resident_id);
create index idx_guest_logs_check_in_at on public.guest_logs(check_in_at desc);
create index idx_guest_logs_entry_status on public.guest_logs(entry_status);
create unique index uq_guest_logs_one_open
  on public.guest_logs(guest_visit_id)
  where entry_status = 'checked_in' and check_out_at is null;

create trigger trg_guest_logs_updated_at
  before update on public.guest_logs
  for each row execute function public.set_updated_at();

-- 17. Historical Resident Logs (imported from verified Excel exports; separate from operational logs)
create table public.historical_resident_logs (
  id uuid primary key default gen_random_uuid(),
  original_record_id uuid not null unique,
  resident_id uuid references public.residents(id) on delete set null,
  original_resident_code text not null,
  original_resident_name text not null,
  original_building_no text not null,
  original_unit_no text not null,
  check_in_at timestamptz not null,
  check_out_at timestamptz not null,
  check_in_location text not null,
  check_out_location text not null,
  duration_minutes integer not null check (duration_minutes >= 0),
  verification_method text not null,
  original_export_code text not null,
  import_batch_id uuid not null references public.import_batches(id) on delete cascade,
  imported_at timestamptz not null default timezone('utc', now()),
  constraint chk_hist_resident_logs_order check (check_out_at >= check_in_at)
);

create index idx_hist_resident_logs_check_in on public.historical_resident_logs(check_in_at desc);
create index idx_hist_resident_logs_batch_id on public.historical_resident_logs(import_batch_id);

-- 18. Historical Guest Logs (imported from verified Excel exports; separate from operational logs)
create table public.historical_guest_logs (
  id uuid primary key default gen_random_uuid(),
  original_record_id uuid not null unique,
  guest_id uuid references public.guests(id) on delete set null,
  host_resident_id uuid references public.residents(id) on delete set null,
  original_guest_code text not null,
  original_guest_name text not null,
  original_guest_visit_id uuid not null,
  original_host_resident_code text not null,
  original_host_resident_name text not null,
  original_building_no text not null,
  original_unit_no text not null,
  purpose_of_visit text not null,
  check_in_at timestamptz not null,
  check_out_at timestamptz not null,
  check_in_location text not null,
  check_out_location text not null,
  duration_minutes integer not null check (duration_minutes >= 0),
  verification_method text not null,
  original_export_code text not null,
  import_batch_id uuid not null references public.import_batches(id) on delete cascade,
  imported_at timestamptz not null default timezone('utc', now()),
  constraint chk_hist_guest_logs_order check (check_out_at >= check_in_at)
);

create index idx_hist_guest_logs_check_in on public.historical_guest_logs(check_in_at desc);
create index idx_hist_guest_logs_batch_id on public.historical_guest_logs(import_batch_id);

-- 19. Daily Summaries (compact daily aggregates preserved after log cleanup)
create table public.daily_summaries (
  id uuid primary key default gen_random_uuid(),
  summary_date date not null unique,
  resident_check_in_count integer not null default 0 check (resident_check_in_count >= 0),
  resident_check_out_count integer not null default 0 check (resident_check_out_count >= 0),
  guest_check_in_count integer not null default 0 check (guest_check_in_count >= 0),
  guest_check_out_count integer not null default 0 check (guest_check_out_count >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_daily_summaries_updated_at
  before update on public.daily_summaries
  for each row execute function public.set_updated_at();

-- 20. Audit Logs
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_profile_id uuid references public.profiles(id) on delete set null,
  actor_email text,
  action text not null,
  entity_type text not null,
  entity_id text,
  reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index idx_audit_logs_created_at on public.audit_logs(created_at desc);
create index idx_audit_logs_entity on public.audit_logs(entity_type, entity_id);

-- 21. Settings
create table public.settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  value jsonb not null,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger trg_settings_updated_at
  before update on public.settings
  for each row execute function public.set_updated_at();

-- Default application settings seed
insert into public.settings (key, value)
values
  ('association_name', '"Resident Portal"'::jsonb),
  ('association_identifier', '"ASSOC-001"'::jsonb),
  ('display_timezone', '"Asia/Manila"'::jsonb),
  ('default_radius_meters', '50'::jsonb),
  ('storage_warning_percent', '80'::jsonb),
  ('storage_critical_percent', '90'::jsonb),
  ('configured_storage_limit_mb', '500'::jsonb)
on conflict (key) do nothing;
