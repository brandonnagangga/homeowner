-- Backfill any legacy homeowner profiles that were created before instant invite onboarding
-- and therefore have homeowner_id IS NULL or no primary resident record.

do $$
declare
  p record;
  v_homeowner_id uuid;
  v_building_id uuid;
  v_unit_id uuid;
  v_first_name text;
  v_last_name text;
begin
  for p in
    select id, email, full_name, homeowner_id, requested_building_no, requested_unit_no
    from public.profiles
    where role = 'homeowner'
  loop
    v_homeowner_id := p.homeowner_id;

    -- 1. Ensure a homeowners record exists and is linked to profiles.homeowner_id
    if v_homeowner_id is null then
      select id into v_homeowner_id
      from public.homeowners
      where lower(email) = lower(p.email)
      limit 1;

      if v_homeowner_id is null then
        v_first_name := split_part(trim(coalesce(p.full_name, 'Homeowner')), ' ', 1);
        v_last_name := nullif(trim(substring(trim(coalesce(p.full_name, '')) from length(v_first_name) + 1)), '');
        if v_last_name is null then
          v_last_name := v_first_name;
        end if;

        insert into public.homeowners (
          homeowner_code,
          first_name,
          last_name,
          email,
          status
        )
        values (
          'OWN-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
          v_first_name,
          v_last_name,
          lower(p.email),
          'active'
        )
        returning id into v_homeowner_id;
      end if;

      update public.profiles
      set homeowner_id = v_homeowner_id,
          approval_status = 'approved',
          approved_at = coalesce(approved_at, now())
      where id = p.id;
    end if;

    -- 2. Ensure the homeowner is linked to a unit (using requested building/unit or first active unit)
    select unit_id into v_unit_id
    from public.unit_owners
    where homeowner_id = v_homeowner_id
      and is_current = true
    limit 1;

    if v_unit_id is null and p.requested_building_no is not null and p.requested_unit_no is not null then
      select u.id into v_unit_id
      from public.units u
      join public.buildings b on b.id = u.building_id
      where lower(b.building_no) = lower(p.requested_building_no)
        and lower(u.unit_no) = lower(p.requested_unit_no)
      limit 1;
    end if;

    if v_unit_id is null then
      select id into v_unit_id
      from public.units
      where status = 'active'
      order by created_at asc
      limit 1;
    end if;

    if v_unit_id is not null then
      if not exists (
        select 1 from public.unit_owners
        where homeowner_id = v_homeowner_id
          and unit_id = v_unit_id
          and is_current = true
      ) then
        insert into public.unit_owners (unit_id, homeowner_id, ownership_start_date, is_current)
        values (v_unit_id, v_homeowner_id, current_date, true)
        on conflict do nothing;
      end if;

      -- 3. Ensure at least one active primary resident record exists so Check In / Out works immediately
      if not exists (
        select 1 from public.residents
        where homeowner_id = v_homeowner_id
          and status = 'active'
      ) then
        v_first_name := split_part(trim(coalesce(p.full_name, 'Homeowner')), ' ', 1);
        v_last_name := nullif(trim(substring(trim(coalesce(p.full_name, '')) from length(v_first_name) + 1)), '');
        if v_last_name is null then
          v_last_name := v_first_name;
        end if;

        insert into public.residents (
          resident_code,
          homeowner_id,
          unit_id,
          relationship_to_owner,
          first_name,
          last_name,
          email,
          status
        )
        values (
          'RES-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
          v_homeowner_id,
          v_unit_id,
          'Registered Owner',
          v_first_name,
          v_last_name,
          lower(p.email),
          'active'
        );
      end if;
    end if;
  end loop;
end $$;
