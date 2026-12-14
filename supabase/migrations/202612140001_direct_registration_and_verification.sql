-- Track A Migration: Direct Homeowner Registration, Email Verification & Property Verification
-- Non-destructive additive migration (preserves all existing accounts and records).

alter table public.profiles
  add column if not exists email_verified_at timestamptz,
  add column if not exists property_verification_status text not null default 'not_verified'
    check (property_verification_status in ('not_verified', 'verified')),
  add column if not exists property_verified_by uuid references public.profiles(id) on delete set null,
  add column if not exists property_verified_at timestamptz;

create index if not exists idx_profiles_property_verification
  on public.profiles(property_verification_status);

-- Backfill existing active profiles so existing homeowners remain functional without re-verifying
update public.profiles
set email_verified_at = coalesce(email_verified_at, created_at)
where is_active = true
  and email_verified_at is null;

-- Allow authenticated homeowners to read active buildings and units during Step 3 of Account Setup
drop policy if exists buildings_select_authenticated_homeowner on public.buildings;
create policy buildings_select_authenticated_homeowner on public.buildings
  for select
  using (
    public.current_user_role() = 'homeowner'
    and status = 'active'
  );

drop policy if exists units_select_authenticated_homeowner on public.units;
create policy units_select_authenticated_homeowner on public.units
  for select
  using (
    public.current_user_role() = 'homeowner'
    and status = 'active'
  );
