-- Keep existing attendance and archive rows. The application uses one
-- transaction per event and keeps the device's location in a protected record.
alter table public.resident_logs
  add column check_in_device_id uuid,
  add column check_out_device_id uuid,
  add column check_out_recording_method text check (check_out_recording_method in ('self_service', 'guard_assisted')),
  add column check_out_recorded_by_name text;
alter table public.guest_logs
  add column check_in_device_id uuid,
  add column check_out_device_id uuid,
  add column check_out_recording_method text check (check_out_recording_method in ('self_service', 'guard_assisted')),
  add column check_out_recorded_by_name text;
alter table public.historical_resident_logs
  add column check_in_device_id uuid,
  add column check_out_device_id uuid,
  add column check_out_recording_method text check (check_out_recording_method in ('self_service', 'guard_assisted')),
  add column check_out_recorded_by_name text;
alter table public.historical_guest_logs
  add column check_in_device_id uuid,
  add column check_out_device_id uuid,
  add column check_out_recording_method text check (check_out_recording_method in ('self_service', 'guard_assisted')),
  add column check_out_recorded_by_name text;

create table public.guard_building_assignments (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  building_id uuid not null references public.buildings(id) on delete cascade,
  primary key (profile_id, building_id)
);
alter table public.guard_building_assignments enable row level security;
create policy guard_building_assignments_admin on public.guard_building_assignments
  for all to authenticated using (public.is_active_admin()) with check (public.is_active_admin());
grant select, insert, update, delete on public.guard_building_assignments to authenticated;

-- Existing guards keep their site-wide duty until a building is assigned.
create function public.presence_building_allowed(p_profile uuid, p_building text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_profile and p.is_active and p.approval_status <> 'rejected'
      and (p.role = 'admin' or (p.role = 'staff' and (
        not exists (select 1 from public.guard_building_assignments a where a.profile_id = p.id)
        or exists (
          select 1 from public.guard_building_assignments a
          join public.buildings b on b.id = a.building_id
          where a.profile_id = p.id and b.building_no = p_building
        )
      )))
  )
$$;
revoke all on function public.presence_building_allowed(uuid, text) from public, anon, authenticated;
grant execute on function public.presence_building_allowed(uuid, text) to service_role;

create function public.can_read_presence_building(p_building text)
returns boolean
language sql stable security definer set search_path = ''
as $$ select public.presence_building_allowed(auth.uid(), p_building) $$;
revoke all on function public.can_read_presence_building(text) from public, anon;
grant execute on function public.can_read_presence_building(text) to authenticated;

drop policy resident_logs_select_staff on public.resident_logs;
create policy resident_logs_select_staff on public.resident_logs
  for select to authenticated using (public.can_read_presence_building(snapshot_building_no));
drop policy guest_logs_select_staff on public.guest_logs;
create policy guest_logs_select_staff on public.guest_logs
  for select to authenticated using (public.can_read_presence_building(snapshot_building_no));

create table public.presence_events (
  id uuid primary key default gen_random_uuid(),
  resident_log_id uuid references public.resident_logs(id) on delete set null,
  guest_log_id uuid references public.guest_logs(id) on delete set null,
  action text not null check (action in ('check_in', 'check_out')),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text not null,
  recording_method text not null check (recording_method in ('self_service', 'guard_assisted')),
  device_id uuid,
  reference_location_id uuid references public.locations(id) on delete set null,
  reference_location text not null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  distance_meters double precision not null check (distance_meters between 0 and 100),
  accuracy_meters double precision not null check (accuracy_meters > 0 and accuracy_meters <= 50),
  measured_at timestamptz not null,
  recorded_at timestamptz not null default now(),
  building_no text not null,
  host_status text check (host_status in ('inside', 'checked_out', 'no_active', 'not_inside')),
  unique (resident_log_id, action),
  unique (guest_log_id, action)
);
alter table public.presence_events enable row level security;
create policy presence_events_select_office on public.presence_events
  for select to authenticated using (public.can_read_presence_building(building_no));
revoke insert, update, delete on public.presence_events from anon, authenticated;
grant select on public.presence_events to authenticated;
grant insert on public.presence_events to service_role;

-- The earlier index protects each visit. This index also protects the guest
-- across multiple visits. Report existing conflicts instead of closing records.
do $$
begin
  if exists (
    select guest_id from public.guest_logs
    where entry_status = 'checked_in' and check_out_at is null
    group by guest_id having count(*) > 1
  ) then
    raise exception 'Resolve existing guests with more than one active visit before applying the presence migration.';
  end if;
end $$;
create unique index uq_guest_logs_one_open_person on public.guest_logs (guest_id)
  where entry_status = 'checked_in' and check_out_at is null;

-- Archived exports still mark completed records from the administrator route.
revoke insert, update on public.resident_logs, public.guest_logs from anon, authenticated;
grant update(exported_batch_id) on public.resident_logs, public.guest_logs to authenticated;
drop policy resident_logs_update_staff on public.resident_logs;
drop policy resident_logs_update_own_homeowner on public.resident_logs;
drop policy guest_logs_update_staff on public.guest_logs;
create policy resident_logs_update_export_admin on public.resident_logs
  for update to authenticated using (public.is_active_admin() and check_out_at is not null)
  with check (public.is_active_admin() and check_out_at is not null);
create policy guest_logs_update_export_admin on public.guest_logs
  for update to authenticated using (public.is_active_admin() and check_out_at is not null)
  with check (public.is_active_admin() and check_out_at is not null);
revoke insert on public.resident_log_pets from anon, authenticated;

drop policy resident_logs_delete_admin on public.resident_logs;
drop policy guest_logs_delete_admin on public.guest_logs;
create policy resident_logs_delete_archived on public.resident_logs for delete to authenticated
  using (public.is_active_admin() and entry_status = 'checked_out' and check_out_at is not null and exported_batch_id is not null);
create policy guest_logs_delete_archived on public.guest_logs for delete to authenticated
  using (public.is_active_admin() and entry_status = 'checked_out' and check_out_at is not null and exported_batch_id is not null);

-- Internal insert helper. A fixed table allowlist and quoted schema columns
-- preserve column defaults. The supplied data comes from server-side services.
create function public.presence_insert(p_table regclass, p_row jsonb)
returns uuid
language plpgsql set search_path = ''
as $$
declare
  cols text;
  new_id uuid;
begin
  if not (p_table = any(array[
    'public.resident_logs'::regclass, 'public.guest_logs'::regclass,
    'public.guests'::regclass, 'public.guest_visits'::regclass
  ])) then
    raise exception 'Invalid table';
  end if;
  select string_agg(quote_ident(attname), ', ' order by attnum) into cols
  from pg_catalog.pg_attribute
  where attrelid = p_table and attnum > 0 and not attisdropped and p_row ? attname::text;
  execute format('insert into %s (%s) select %s from jsonb_populate_record(null::%s, $1) returning id',
    p_table, cols, cols, p_table) into new_id using p_row;
  return new_id;
end $$;
revoke all on function public.presence_insert(regclass, jsonb) from public, anon, authenticated;
grant execute on function public.presence_insert(regclass, jsonb) to service_role;

create function public.presence_close(p_table regclass, p_id uuid, p_changes jsonb)
returns void
language plpgsql set search_path = ''
as $$
declare
  assignments text;
  affected integer;
begin
  if p_table not in ('public.resident_logs'::regclass, 'public.guest_logs'::regclass) then
    raise exception 'Invalid attendance table';
  end if;
  select string_agg(format('%I = r.%I', attname, attname), ', ' order by attnum) into assignments
  from pg_catalog.pg_attribute
  where attrelid = p_table and attnum > 0 and not attisdropped and p_changes ? attname::text
    and (attname like 'check_out_%' or attname like 'snapshot_check_out_%'
      or attname in ('duration_minutes', 'entry_status'));
  execute format('update %s l set %s from jsonb_populate_record(null::%s, $1) as r
    where l.id = $2 and l.entry_status = ''checked_in'' and l.check_out_at is null',
    p_table, assignments, p_table) using p_changes, p_id;
  get diagnostics affected = row_count;
  if affected <> 1 then raise exception using errcode = 'P0001', message = 'Check-out was already recorded.'; end if;
end $$;
revoke all on function public.presence_close(regclass, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.presence_close(regclass, uuid, jsonb) to service_role;

create function public.commit_presence(p_actor uuid, p_kind text, p_payload jsonb)
returns void
language plpgsql set search_path = ''
as $$
declare
  actor public.profiles%rowtype;
  ref public.locations%rowtype;
  evidence jsonb := p_payload->'evidence';
  rows jsonb := p_payload->'rows';
  measured timestamptz;
  stamp timestamptz := clock_timestamp();
  lat double precision := (evidence->>'latitude')::double precision;
  lon double precision := (evidence->>'longitude')::double precision;
  accuracy double precision := (evidence->>'accuracyMeters')::double precision;
  h double precision;
  distance double precision;
  direction text;
  method text;
  item jsonb;
  pet jsonb;
  log_id uuid;
  person_id uuid;
  building text;
  visit_id uuid;
  visitor public.guests%rowtype;
  host_id uuid;
  host_status text;
  visit_status text;
  lock_key text;
begin
  if p_kind not in ('resident_in', 'resident_out', 'guest_in', 'guest_out', 'guest_new') then
    raise exception 'Invalid attendance operation';
  end if;
  select * into actor from public.profiles where id = p_actor and is_active and approval_status <> 'rejected';
  if not found or (actor.role = 'homeowner' and p_kind not in ('resident_in','resident_out')) then
    raise exception using errcode = '42501', message = 'Access not allowed.';
  end if;
  method := case when actor.role = 'homeowner' then 'self_service' else 'guard_assisted' end;
  direction := case when p_kind in ('resident_out','guest_out') then 'check_out' else 'check_in' end;
  select * into ref from public.locations where id = (evidence->>'locationId')::uuid and status = 'active' for share;
  if not found then raise exception 'The check-in and check-out location is not available. Contact the administrator.'; end if;
  if ref.allowed_transaction_type not in ('both', direction) then
    raise exception 'This location does not allow this transaction.';
  end if;
  measured := to_timestamp((evidence->>'timestampMs')::double precision / 1000);
  if measured is null or measured < stamp - interval '30 seconds' or measured > stamp + interval '5 seconds' then
    raise exception 'Your location reading is too old. Try again.';
  end if;
  if lat is null or lon is null or not (lat between -90 and 90 and lon between -180 and 180) then
    raise exception 'We cannot detect your location. Enable location access and try again.';
  end if;
  if accuracy is null or not (accuracy > 0 and accuracy <= 50) then
    raise exception 'Your location is not accurate enough. Move to an open area and try again.';
  end if;

  h := power(sin(radians(ref.latitude - lat) / 2), 2)
    + cos(radians(lat)) * cos(radians(ref.latitude)) * power(sin(radians(ref.longitude - lon) / 2), 2);
  distance := round((6371000 * 2 * atan2(sqrt(least(1, h)), sqrt(greatest(0, 1 - h))))::numeric, 6);
  if distance > 100 then
    raise exception 'You are outside the 100-meter check-in and check-out area. Move closer to the tagged location.';
  end if;

  if p_kind = 'guest_new' then
    if nullif(p_payload->>'knownGuestId', '') is not null then
      select * into strict visitor from public.guests where id = (p_payload->>'knownGuestId')::uuid;
      person_id := visitor.id;
    else
      person_id := public.presence_insert('public.guests', p_payload->'guest');
    end if;
    visit_id := public.presence_insert('public.guest_visits', (p_payload->'visit') || jsonb_build_object('guest_id', person_id));
    rows := jsonb_build_array((p_payload->'log') || jsonb_build_object('guest_id', person_id, 'guest_visit_id', visit_id));
  end if;

  if rows is null or jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) not between 1 and 20 then
    raise exception 'Select at least one person.';
  end if;

  for item in select value from jsonb_array_elements(rows) order by value->>'resident_id', value->>'id' loop
    host_status := null;
    if p_kind in ('resident_in','resident_out') then
      person_id := (item->>'resident_id')::uuid;
      select b.building_no into strict building from public.residents r
        join public.units u on u.id = r.unit_id join public.buildings b on b.id = u.building_id
        where r.id = person_id and r.status = 'active'
        and (actor.role <> 'homeowner' or r.homeowner_id = actor.homeowner_id)
        for share of r;
    else
      visit_id := (item->>'guest_visit_id')::uuid;
      select b.building_no, v.host_resident_id, v.guest_id, v.visit_status into strict building, host_id, person_id, visit_status
        from public.guest_visits v join public.units u on u.id = v.unit_id
        join public.buildings b on b.id = u.building_id where v.id = visit_id for update of v;
    end if;
    if actor.role <> 'homeowner' and not public.presence_building_allowed(actor.id, building) then
      raise exception using errcode = '42501', message = 'Access not allowed for this building.';
    end if;

    if p_kind = 'resident_in' then
      log_id := public.presence_insert('public.resident_logs', item || jsonb_build_object('processed_by', actor.id,
        'location_verification_status', 'verified', 'check_in_at', stamp, 'check_in_distance_km', distance / 1000,
        'check_in_device_id', evidence->>'deviceId'));
    elsif p_kind = 'resident_out' then
      select l.id into strict log_id from public.resident_logs l where l.id = (item->>'id')::uuid and l.resident_id = person_id;
      perform public.presence_close('public.resident_logs', log_id, item || jsonb_build_object(
        'check_out_at', stamp, 'check_out_distance_km', distance / 1000,
        'check_out_device_id', evidence->>'deviceId', 'check_out_recording_method', method,
        'check_out_recorded_by_name', actor.full_name));
    elsif p_kind in ('guest_new','guest_in') then
      if p_kind = 'guest_in' and visit_status = 'completed' then
        raise exception 'This guest visit is already completed.';
      end if;
      -- Reuse the Guest ID when available. Also block a second active entry for
      -- the same name and contact details across duplicate profiles.
      select * into strict visitor from public.guests where id = person_id;
      lock_key := lower(btrim(visitor.first_name || ' ' || visitor.last_name)) || ':' || coalesce(visitor.mobile_number, '');
      perform pg_advisory_xact_lock(hashtextextended(lock_key, 0));
      if exists (
        select 1 from public.guest_logs l join public.guests g on g.id = l.guest_id
        where l.entry_status = 'checked_in' and l.check_out_at is null
        and lower(btrim(g.first_name || ' ' || g.last_name)) = lower(btrim(visitor.first_name || ' ' || visitor.last_name))
        and g.mobile_number is not distinct from visitor.mobile_number
      ) then
        raise exception using errcode = '23505', message = 'This guest is already checked in.';
      end if;
      select case
        when exists (select 1 from public.residents r where r.id = host_id and r.status <> 'active') then 'not_inside'
        when exists (select 1 from public.resident_logs l where l.resident_id = host_id and l.entry_status = 'checked_in' and l.check_out_at is null) then 'inside'
        when exists (select 1 from public.resident_logs l where l.resident_id = host_id and l.check_out_at is not null) then 'checked_out'
        else 'no_active' end into host_status;
      if p_payload->>'reviewedHostStatus' is not null
        and host_status <> (p_payload->>'reviewedHostStatus') then
        raise exception 'The host presence changed. Review it and try again.';
      end if;
      log_id := public.presence_insert('public.guest_logs', item || jsonb_build_object(
        'guest_id', person_id, 'host_resident_id', host_id, 'processed_by', actor.id,
        'location_verification_status', 'verified', 'check_in_at', stamp, 'check_in_distance_km', distance / 1000,
        'check_in_device_id', evidence->>'deviceId'));
      update public.guest_visits set visit_status = 'checked_in' where id = visit_id;
    else
      select l.id into strict log_id from public.guest_logs l where l.id = (item->>'id')::uuid and l.guest_visit_id = visit_id;
      perform public.presence_close('public.guest_logs', log_id, item || jsonb_build_object(
        'check_out_at', stamp, 'check_out_distance_km', distance / 1000,
        'check_out_device_id', evidence->>'deviceId', 'check_out_recording_method', method,
        'check_out_recorded_by_name', actor.full_name));
      update public.guest_visits set visit_status = 'completed' where id = visit_id;
    end if;
    insert into public.presence_events (resident_log_id, guest_log_id, action, actor_id, actor_name,
      recording_method, device_id, reference_location_id, reference_location, latitude, longitude,
      distance_meters, accuracy_meters, measured_at, recorded_at, building_no, host_status)
    values (case when p_kind like 'resident_%' then log_id end, case when p_kind like 'guest_%' then log_id end,
      direction, actor.id, actor.full_name, method, (evidence->>'deviceId')::uuid, ref.id, ref.name,
      lat, lon, distance, accuracy, measured, stamp, building, host_status);

    if p_kind like 'resident_%' then
      for pet in select value from jsonb_array_elements(coalesce(p_payload->'pets', '[]'::jsonb)) loop
        insert into public.resident_log_pets (resident_log_id, pet_id, event_type, snapshot_pet_name, snapshot_pet_type)
        values (log_id, (pet->>'id')::uuid, direction, pet->>'name', pet->>'type');
      end loop;
    end if;
  end loop;
end $$;
revoke all on function public.commit_presence(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.commit_presence(uuid, text, jsonb) to service_role;
