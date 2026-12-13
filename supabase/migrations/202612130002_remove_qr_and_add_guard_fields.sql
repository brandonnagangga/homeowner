-- Requirement Update: Remove QR-based check-in/check-out and add Guard-Assisted tracking
-- Preserves all existing resident, guest, visit, operational log, and historical log records.

-- 1. Drop unused QR credential and challenge tables (no log tables depend on them)
drop table if exists public.location_qr_challenges cascade;
drop table if exists public.guest_qr_codes cascade;
drop table if exists public.resident_qr_codes cascade;

-- 2. Update resident_logs to support recording_method ('self_service' | 'guard_assisted') and guard name
alter table public.resident_logs
  drop constraint if exists resident_logs_verification_method_check;

alter table public.resident_logs
  add constraint resident_logs_verification_method_check check (
    verification_method in (
      'self_service',
      'guard_assisted',
      'self_service_qr_gps',
      'staff_scanner_qr',
      'staff_manual'
    )
  );

alter table public.resident_logs
  add column if not exists recording_method text not null default 'self_service'
    check (recording_method in ('self_service', 'guard_assisted')),
  add column if not exists recorded_by_name text;

-- Backfill existing resident_logs rows
update public.resident_logs
set recording_method = case
  when verification_method in ('staff_manual', 'staff_scanner_qr', 'guard_assisted') then 'guard_assisted'
  else 'self_service'
end
where recording_method is null
   or (recording_method = 'self_service' and verification_method in ('staff_manual', 'staff_scanner_qr', 'guard_assisted'));

-- 3. Update guest_logs to support recording_method ('self_service' | 'guard_assisted') and guard name
alter table public.guest_logs
  drop constraint if exists guest_logs_verification_method_check;

alter table public.guest_logs
  add constraint guest_logs_verification_method_check check (
    verification_method in (
      'self_service',
      'guard_assisted',
      'self_service_qr_gps',
      'staff_scanner_qr',
      'staff_manual'
    )
  );

alter table public.guest_logs
  add column if not exists recording_method text not null default 'guard_assisted'
    check (recording_method in ('self_service', 'guard_assisted')),
  add column if not exists recorded_by_name text;

-- Backfill existing guest_logs rows
update public.guest_logs
set recording_method = case
  when verification_method in ('self_service', 'self_service_qr_gps') then 'self_service'
  else 'guard_assisted'
end
where recording_method is null
   or (recording_method = 'guard_assisted' and verification_method in ('self_service', 'self_service_qr_gps'));

-- 4. Add recording_method and guard_name to historical log tables for Excel import preservation
alter table public.historical_resident_logs
  add column if not exists recording_method text not null default 'self_service',
  add column if not exists recorded_by_name text;

alter table public.historical_guest_logs
  add column if not exists recording_method text not null default 'guard_assisted',
  add column if not exists recorded_by_name text;
