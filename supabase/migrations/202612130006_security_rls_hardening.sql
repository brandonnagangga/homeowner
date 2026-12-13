-- Security RLS Hardening Migration
-- 1. Prevent homeowners from deleting their own resident_logs or mutating guest_visits directly.
-- 2. Enforce unit_id ownership against unit_owners on residents, vehicles, and pets.
-- 3. Pin search_path on set_updated_at trigger function.

-- Helper: returns true when the current approved homeowner owns the given unit_id
create or replace function public.homeowner_owns_unit(target_unit_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.unit_owners uo
    where uo.unit_id = target_unit_id
      and uo.homeowner_id = public.current_approved_homeowner_id()
      and uo.is_current = true
  );
$$;

-- Tighten resident_logs: homeowners may SELECT, INSERT, and UPDATE (checkout) own logs, never DELETE
drop policy if exists resident_logs_own_homeowner on public.resident_logs;

drop policy if exists resident_logs_select_own_homeowner on public.resident_logs;
create policy resident_logs_select_own_homeowner on public.resident_logs
  for select
  using (
    exists (
      select 1
      from public.residents r
      where r.id = resident_logs.resident_id
        and r.homeowner_id = public.current_approved_homeowner_id()
    )
  );

drop policy if exists resident_logs_insert_own_homeowner on public.resident_logs;
create policy resident_logs_insert_own_homeowner on public.resident_logs
  for insert
  with check (
    exists (
      select 1
      from public.residents r
      where r.id = resident_logs.resident_id
        and r.homeowner_id = public.current_approved_homeowner_id()
    )
  );

drop policy if exists resident_logs_update_own_homeowner on public.resident_logs;
create policy resident_logs_update_own_homeowner on public.resident_logs
  for update
  using (
    exists (
      select 1
      from public.residents r
      where r.id = resident_logs.resident_id
        and r.homeowner_id = public.current_approved_homeowner_id()
    )
    and resident_logs.entry_status = 'checked_in'
  )
  with check (
    exists (
      select 1
      from public.residents r
      where r.id = resident_logs.resident_id
        and r.homeowner_id = public.current_approved_homeowner_id()
    )
  );

-- Tighten guest_visits: homeowners may SELECT visits hosted by their household, never DELETE/INSERT/UPDATE directly
drop policy if exists guest_visits_own_homeowner on public.guest_visits;
create policy guest_visits_select_own_homeowner on public.guest_visits
  for select
  using (
    exists (
      select 1
      from public.residents r
      where r.id = guest_visits.host_resident_id
        and r.homeowner_id = public.current_approved_homeowner_id()
    )
  );

-- Tighten residents: require homeowner_id match AND unit_id ownership
drop policy if exists residents_insert_own_homeowner on public.residents;
create policy residents_insert_own_homeowner on public.residents
  for insert
  with check (
    homeowner_id = public.current_approved_homeowner_id()
    and public.homeowner_owns_unit(unit_id)
  );

drop policy if exists residents_update_own_homeowner on public.residents;
create policy residents_update_own_homeowner on public.residents
  for update
  using (homeowner_id = public.current_approved_homeowner_id())
  with check (
    homeowner_id = public.current_approved_homeowner_id()
    and public.homeowner_owns_unit(unit_id)
  );

-- Tighten homeowner_vehicles: require unit_id ownership
drop policy if exists homeowner_vehicles_own_homeowner on public.homeowner_vehicles;
create policy homeowner_vehicles_own_homeowner on public.homeowner_vehicles
  for all
  using (homeowner_id = public.current_approved_homeowner_id())
  with check (
    homeowner_id = public.current_approved_homeowner_id()
    and public.homeowner_owns_unit(unit_id)
  );

-- Tighten homeowner_pets: require unit_id ownership
drop policy if exists homeowner_pets_own_homeowner on public.homeowner_pets;
create policy homeowner_pets_own_homeowner on public.homeowner_pets
  for all
  using (homeowner_id = public.current_approved_homeowner_id())
  with check (
    homeowner_id = public.current_approved_homeowner_id()
    and public.homeowner_owns_unit(unit_id)
  );

-- Pin search_path on set_updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
