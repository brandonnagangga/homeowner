-- Allow approved homeowners to read their own homeowner record, unit_owners, units, buildings, and active reference locations.
-- Without these SELECT policies, homeowners see "Building — · Unit —" and cannot add household residents.

drop policy if exists homeowners_select_own_homeowner on public.homeowners;
create policy homeowners_select_own_homeowner on public.homeowners
  for select
  using (id = public.current_approved_homeowner_id());

drop policy if exists unit_owners_select_own_homeowner on public.unit_owners;
create policy unit_owners_select_own_homeowner on public.unit_owners
  for select
  using (homeowner_id = public.current_approved_homeowner_id());

drop policy if exists units_select_own_homeowner on public.units;
create policy units_select_own_homeowner on public.units
  for select
  using (public.homeowner_owns_unit(id));

drop policy if exists buildings_select_own_homeowner on public.buildings;
create policy buildings_select_own_homeowner on public.buildings
  for select
  using (
    exists (
      select 1
      from public.units u
      where u.building_id = buildings.id
        and public.homeowner_owns_unit(u.id)
    )
  );

drop policy if exists locations_select_homeowner on public.locations;
create policy locations_select_homeowner on public.locations
  for select
  using (
    public.current_approved_homeowner_id() is not null
    and status = 'active'
  );
