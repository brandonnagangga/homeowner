-- Record accompanying guests in the same transaction as the household check-in.
create function public.commit_homeowner_guest_check_in(p_actor uuid, p_payload jsonb)
returns void
language plpgsql set search_path = ''
as $$
declare
  homeowner uuid;
  host public.resident_logs%rowtype;
  event public.presence_events%rowtype;
  guests jsonb := p_payload->'guests';
  item jsonb;
  guest public.guests%rowtype;
  first_name text;
  last_name text;
  guest_name_key text;
  phone text;
  visit_id uuid;
  log_id uuid;
begin
  select p.homeowner_id into homeowner from public.profiles p
    where p.id = p_actor and p.role = 'homeowner' and p.is_active
      and p.approval_status <> 'rejected'
    for share;
  if homeowner is null then
    raise exception using errcode = '42501', message = 'Access not allowed.';
  end if;
  if guests is null or jsonb_typeof(guests) <> 'array'
    or jsonb_array_length(guests) not between 1 and 5 then
    raise exception 'Add between one and five accompanying guests.';
  end if;

  perform public.commit_presence(p_actor, 'resident_in', p_payload);

  -- The first resident in this request is the host. Reuse their verified event.
  select l.* into strict host from public.resident_logs l
    join public.residents r on r.id = l.resident_id and r.unit_id = l.unit_id
    where l.id = (p_payload->'rows'->0->>'id')::uuid and r.homeowner_id = homeowner
      and r.status = 'active' and l.processed_by = p_actor
      and l.entry_status = 'checked_in' and l.check_out_at is null;
  select e.* into strict event from public.presence_events e
    where e.resident_log_id = host.id and e.action = 'check_in'
      and e.actor_id = p_actor and e.recording_method = 'self_service';

  -- Order the locks consistently when several households arrive with the same guests.
  for item in select value from jsonb_array_elements(guests)
    order by lower(btrim(value->>'firstName') || ' ' || btrim(value->>'lastName')),
      coalesce(btrim(value->>'mobileNumber'), '')
  loop
    first_name := btrim(item->>'firstName');
    last_name := btrim(item->>'lastName');
    phone := nullif(btrim(item->>'mobileNumber'), '');
    if first_name is null or length(first_name) not between 1 and 80
      or last_name is null or length(last_name) not between 1 and 80
      or (phone is not null and phone !~ '^[0-9]{7,15}$') then
      raise exception 'Invalid accompanying guest details.';
    end if;

    guest_name_key := lower(first_name || ' ' || last_name);
    perform pg_advisory_xact_lock(hashtextextended(guest_name_key || ':' || coalesce(phone, ''), 0));
    if exists (
      select 1 from public.guest_logs l join public.guests g on g.id = l.guest_id
      where l.entry_status = 'checked_in' and l.check_out_at is null
        and lower(btrim(g.first_name || ' ' || g.last_name)) = guest_name_key
        and g.mobile_number is not distinct from phone
    ) then
      raise exception using errcode = '23505', message = 'This guest is already checked in.';
    end if;

    select g.* into guest from public.guests g
      where lower(btrim(g.first_name || ' ' || g.last_name)) = guest_name_key
        and g.mobile_number is not distinct from phone
      order by g.created_at, g.id limit 1;
    if not found then
      insert into public.guests (guest_code, first_name, last_name, mobile_number, registered_by)
      values ('GST-' || upper(replace(gen_random_uuid()::text, '-', '')), first_name, last_name, phone, p_actor)
      returning * into guest;
    end if;

    insert into public.guest_visits (visit_code, guest_id, host_resident_id, unit_id,
      snapshot_host_name, snapshot_building_no, snapshot_unit_no, purpose_of_visit,
      expected_visit_date, valid_from, valid_until, visit_status, registered_by)
    values ('VIS-' || upper(replace(gen_random_uuid()::text, '-', '')), guest.id, host.resident_id,
      host.unit_id, host.snapshot_resident_name, event.building_no, host.snapshot_unit_no, 'Personal Visit',
      (event.recorded_at at time zone 'Asia/Manila')::date, event.recorded_at,
      event.recorded_at + interval '12 hours', 'checked_in', p_actor)
    returning id into visit_id;

    insert into public.guest_logs (guest_visit_id, guest_id, host_resident_id, snapshot_guest_code,
      snapshot_guest_name, snapshot_host_resident_code, snapshot_host_resident_name,
      snapshot_building_no, snapshot_unit_no, snapshot_purpose_of_visit, check_in_at,
      check_in_location_id, snapshot_check_in_location, check_in_distance_km, check_in_accuracy_meters,
      check_in_location_availability, check_in_device_id, snapshot_reference_location, entry_status,
      recording_method, recorded_by_name, verification_method, location_verification_status, processed_by)
    values (visit_id, guest.id, host.resident_id, guest.guest_code,
      concat_ws(' ', guest.first_name, nullif(guest.middle_name, ''), guest.last_name, nullif(guest.suffix, '')),
      host.snapshot_resident_code, host.snapshot_resident_name, event.building_no, host.snapshot_unit_no,
      'Personal Visit', event.recorded_at, event.reference_location_id, event.reference_location,
      event.distance_meters / 1000, event.accuracy_meters, 'available', event.device_id, event.reference_location,
      'checked_in', 'self_service', event.actor_name, 'self_service', 'verified', p_actor)
    returning id into log_id;

    insert into public.presence_events (guest_log_id, action, actor_id, actor_name, recording_method,
      device_id, reference_location_id, reference_location, latitude, longitude, distance_meters,
      accuracy_meters, measured_at, recorded_at, building_no, host_status)
    values (log_id, event.action, event.actor_id, event.actor_name, event.recording_method, event.device_id,
      event.reference_location_id, event.reference_location, event.latitude, event.longitude,
      event.distance_meters, event.accuracy_meters, event.measured_at, event.recorded_at, event.building_no, 'inside');
  end loop;
end $$;

revoke all on function public.commit_homeowner_guest_check_in(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.commit_homeowner_guest_check_in(uuid, jsonb) to service_role;
