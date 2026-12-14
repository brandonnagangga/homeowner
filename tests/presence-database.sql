-- Run on a disposable PostgreSQL database after applying Supabase migrations.
begin;

insert into auth.users (id) values
  ('10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000003');
insert into public.homeowners (id, homeowner_code, first_name, last_name)
values ('20000000-0000-4000-8000-000000000001', 'TEST-OWNER', 'Test', 'Owner');
insert into public.profiles (id, email, full_name, role, homeowner_id) values
  ('10000000-0000-4000-8000-000000000001', 'admin@example.test', 'Test Admin', 'admin', null),
  ('10000000-0000-4000-8000-000000000002', 'guard@example.test', 'Test Guard', 'staff', null),
  ('10000000-0000-4000-8000-000000000003', 'owner@example.test', 'Test Owner', 'homeowner', '20000000-0000-4000-8000-000000000001');
insert into public.buildings (id, building_code, building_no) values
  ('30000000-0000-4000-8000-000000000001', 'TEST-A', 'A'),
  ('30000000-0000-4000-8000-000000000002', 'TEST-B', 'B');
insert into public.units (id, unit_code, building_id, unit_no) values
  ('40000000-0000-4000-8000-000000000001', 'TEST-A1', '30000000-0000-4000-8000-000000000001', '101'),
  ('40000000-0000-4000-8000-000000000002', 'TEST-B1', '30000000-0000-4000-8000-000000000002', '201');
insert into public.residents (id, resident_code, unit_id, homeowner_id, relationship_to_owner, first_name, last_name) values
  ('50000000-0000-4000-8000-000000000001', 'TEST-RES-1', '40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Owner', 'Test', 'Host'),
  ('50000000-0000-4000-8000-000000000002', 'TEST-RES-2', '40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Child', 'Test', 'Resident'),
  ('50000000-0000-4000-8000-000000000003', 'TEST-RES-3', '40000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'Child', 'Test', 'Neighbor');
insert into public.locations (id, location_code, name, latitude, longitude)
values ('60000000-0000-4000-8000-000000000001', 'TEST-LOC', 'Test Gate', 0, 0);
insert into public.guard_building_assignments
values ('10000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001');

create function pg_temp.evidence(meters double precision) returns jsonb language sql as $$
  select jsonb_build_object('latitude', degrees(meters / 6371000), 'longitude', 0,
    'accuracyMeters', 10, 'timestampMs', extract(epoch from clock_timestamp()) * 1000,
    'locationId', '60000000-0000-4000-8000-000000000001', 'deviceId', '70000000-0000-4000-8000-000000000001')
$$;

set local role service_role;
do $$
declare
  admin uuid := '10000000-0000-4000-8000-000000000001';
  guard uuid := '10000000-0000-4000-8000-000000000002';
  owner uuid := '10000000-0000-4000-8000-000000000003';
  host uuid := '50000000-0000-4000-8000-000000000001';
  resident uuid := '50000000-0000-4000-8000-000000000002';
  neighbor uuid := '50000000-0000-4000-8000-000000000003';
  group_id uuid := '80000000-0000-4000-8000-000000000001';
  host_log uuid;
  guest_log uuid;
  visit uuid;
  host_row jsonb;
  resident_row jsonb;
  neighbor_row jsonb;
  out_row jsonb;
  guest_payload jsonb;
begin
  host_row := jsonb_build_object('resident_id', host, 'snapshot_resident_code', 'TEST-RES-1',
    'snapshot_resident_name', 'Test Host', 'snapshot_building_no', 'A', 'snapshot_unit_no', '101',
    'snapshot_check_in_location', 'Test Gate', 'verification_method', 'self_service',
    'recording_method', 'self_service', 'check_in_group_id', group_id);
  resident_row := host_row || jsonb_build_object('resident_id', resident,
    'snapshot_resident_code', 'TEST-RES-2', 'snapshot_resident_name', 'Test Resident');
  neighbor_row := host_row || jsonb_build_object('resident_id', neighbor, 'snapshot_building_no', 'B',
    'snapshot_unit_no', '201', 'snapshot_resident_code', 'TEST-RES-3', 'snapshot_resident_name', 'Test Neighbor',
    'verification_method', 'guard_assisted', 'recording_method', 'guard_assisted');

  begin
    perform public.commit_presence(owner, 'resident_in', jsonb_build_object('rows', jsonb_build_array(host_row), 'evidence', pg_temp.evidence(101)));
    raise exception 'Expected outside check-in to fail';
  exception when raise_exception then
    if sqlerrm not like 'You are outside%' then raise; end if;
  end;

  perform public.commit_presence(owner, 'resident_in', jsonb_build_object('rows', jsonb_build_array(host_row, resident_row), 'evidence', pg_temp.evidence(100)));
  if (select count(*) from public.presence_events where distance_meters = 100 and recording_method = 'self_service') <> 2 then
    raise exception 'Expected two individual check-ins at exactly 100 meters';
  end if;
  if (select count(*) from public.resident_logs where check_in_group_id = group_id) <> 2 then
    raise exception 'Expected both residents to share their check-in group';
  end if;
  begin
    perform public.commit_presence(owner, 'resident_in', jsonb_build_object('rows', jsonb_build_array(host_row), 'evidence', pg_temp.evidence(50)));
    raise exception 'Accepted duplicate active check-in';
  exception when unique_violation then null;
  end;
  begin
    perform public.commit_presence(guard, 'resident_in', jsonb_build_object('rows', jsonb_build_array(neighbor_row), 'evidence', pg_temp.evidence(50)));
    raise exception 'Accepted a guard from another building';
  exception when insufficient_privilege then null;
  end;
  perform public.commit_presence(admin, 'resident_in', jsonb_build_object('rows', jsonb_build_array(neighbor_row), 'evidence', pg_temp.evidence(50)));

  guest_payload := jsonb_build_object('evidence', pg_temp.evidence(50), 'reviewedHostStatus', 'inside',
    'guest', jsonb_build_object('guest_code', 'TEST-GUEST', 'first_name', 'Test', 'last_name', 'Visitor', 'mobile_number', '09000000000'),
    'visit', jsonb_build_object('visit_code', 'TEST-VISIT', 'host_resident_id', host,
      'unit_id', '40000000-0000-4000-8000-000000000001', 'snapshot_host_name', 'Test Host',
      'snapshot_building_no', 'A', 'snapshot_unit_no', '101', 'purpose_of_visit', 'Family Visit',
      'expected_visit_date', current_date, 'valid_from', now(), 'valid_until', now() + interval '1 day'),
    'log', jsonb_build_object('snapshot_guest_code', 'TEST-GUEST', 'snapshot_guest_name', 'Test Visitor',
      'snapshot_host_resident_code', 'TEST-RES-1', 'snapshot_host_resident_name', 'Test Host',
      'snapshot_building_no', 'A', 'snapshot_unit_no', '101', 'snapshot_check_in_location', 'Test Gate',
      'snapshot_purpose_of_visit', 'Family Visit', 'verification_method', 'guard_assisted'));
  perform public.commit_presence(guard, 'guest_new', guest_payload);
  select id, guest_visit_id into strict guest_log, visit from public.guest_logs;
  if not exists (select 1 from public.presence_events where guest_log_id = guest_log and host_status = 'inside' and device_id is not null) then
    raise exception 'Expected recorded guest host presence and device';
  end if;
  begin
    perform public.commit_presence(guard, 'guest_new', guest_payload || jsonb_build_object(
      'guest', (guest_payload->'guest') || '{"guest_code":"TEST-DUPLICATE"}'::jsonb,
      'visit', (guest_payload->'visit') || '{"visit_code":"TEST-DUPLICATE-VISIT"}'::jsonb));
    raise exception 'Accepted another active entry for the same guest';
  exception when unique_violation then null;
  end;
  if (select count(*) from public.guest_visits) <> 1 then
    raise exception 'A failed check-in left an extra visit';
  end if;

  select id into strict host_log from public.resident_logs where resident_id = host;
  out_row := jsonb_build_object('id', host_log, 'resident_id', host, 'entry_status', 'checked_out');
  begin
    perform public.commit_presence(owner, 'resident_out', jsonb_build_object('rows', jsonb_build_array(out_row), 'evidence', pg_temp.evidence(101)));
    raise exception 'Expected outside check-out to fail';
  exception when raise_exception then
    if sqlerrm not like 'You are outside%' then raise; end if;
  end;
  perform public.commit_presence(owner, 'resident_out', jsonb_build_object('rows', jsonb_build_array(out_row), 'evidence', pg_temp.evidence(100)));
  if not exists (select 1 from public.guest_logs where id = guest_log and check_out_at is null)
      or not exists (select 1 from public.resident_logs where resident_id = resident and check_out_at is null) then
    raise exception 'Individual checkout closed another person';
  end if;
  perform public.commit_presence(guard, 'guest_out', jsonb_build_object('rows', jsonb_build_array(
    jsonb_build_object('id', guest_log, 'guest_visit_id', visit, 'entry_status', 'checked_out')), 'evidence', pg_temp.evidence(50)));
  if not exists (select 1 from public.guest_logs where id = guest_log and check_out_at is not null
      and check_out_recorded_by_name = 'Test Guard' and check_out_latitude is null) then
    raise exception 'Expected completed guest entry, guard audit, and private coordinates';
  end if;
  guest_payload := guest_payload || jsonb_build_object(
    'knownGuestId', (select guest_id from public.guest_logs where id = guest_log),
    'visit', (guest_payload->'visit') || '{"visit_code":"TEST-RETURN-VISIT"}'::jsonb);
  begin
    perform public.commit_presence(guard, 'guest_new', guest_payload);
    raise exception 'Accepted an outdated host review';
  exception when raise_exception then
    if sqlerrm <> 'The host presence changed. Review it and try again.' then raise; end if;
  end;
  perform public.commit_presence(guard, 'guest_new',
    guest_payload || '{"reviewedHostStatus":"checked_out"}'::jsonb);
  if not exists (select 1 from public.presence_events where host_status = 'checked_out') then
    raise exception 'Expected guard review of the host checkout';
  end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
do $$
begin
  if (select count(*) from public.resident_logs where entry_status = 'checked_in') <> 1 then
    raise exception 'Guard must see active attendance only for the assigned building';
  end if;
  if has_function_privilege(current_user, 'public.commit_presence(uuid,text,jsonb)', 'EXECUTE')
    or has_function_privilege(current_user, 'public.commit_homeowner_guest_check_in(uuid,jsonb)', 'EXECUTE')
    or has_table_privilege(current_user, 'public.resident_logs', 'INSERT') then
    raise exception 'Guard can bypass the server checks';
  end if;
end $$;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
do $$
begin
  if (select count(*) from public.resident_logs where entry_status = 'checked_in') <> 2 then
    raise exception 'Administrator must see active attendance for both buildings';
  end if;
end $$;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
do $$
begin
  if exists (select 1 from public.presence_events) then
    raise exception 'Homeowner can read private device evidence';
  end if;
end $$;

set local role service_role;
do $$
declare
  owner uuid := '10000000-0000-4000-8000-000000000003';
  guard uuid := '10000000-0000-4000-8000-000000000002';
  host uuid := '50000000-0000-4000-8000-000000000001';
  host_log uuid := gen_random_uuid();
  guest_log uuid;
  visit uuid;
  payload jsonb;
begin
  payload := jsonb_build_object('evidence', pg_temp.evidence(100), 'rows', jsonb_build_array(jsonb_build_object(
    'id', host_log, 'resident_id', host, 'unit_id', '40000000-0000-4000-8000-000000000001',
    'snapshot_resident_code', 'TEST-RES-1', 'snapshot_resident_name', 'Test Host',
    'snapshot_building_no', 'A', 'snapshot_unit_no', '101', 'snapshot_check_in_location', 'Test Gate',
    'verification_method', 'self_service', 'recording_method', 'self_service')),
    'guests', '[{"firstName":"Accompanying","lastName":"Guest"},
                {"firstName":"Test","lastName":"Visitor","mobileNumber":"09000000000"}]'::jsonb);
  begin
    perform public.commit_homeowner_guest_check_in(guard, payload);
    raise exception 'Accepted guest group submission by a guard';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.commit_homeowner_guest_check_in(owner, payload);
    raise exception 'Accepted a group that includes a guest already inside';
  exception when unique_violation then null;
  end;
  if exists (select 1 from public.resident_logs where id = host_log)
    or exists (select 1 from public.guests where first_name = 'Accompanying') then
    raise exception 'A failed guest entry left partial check-in records';
  end if;
  payload := payload || '{"guests":[{"firstName":"Accompanying","lastName":"Guest"}]}'::jsonb;
  begin
    perform public.commit_homeowner_guest_check_in(owner, payload || jsonb_build_object('evidence', pg_temp.evidence(101)));
    raise exception 'Accepted a guest group outside the geofence';
  exception when raise_exception then
    if sqlerrm not like 'You are outside%' then raise; end if;
  end;
  perform public.commit_homeowner_guest_check_in(owner, payload);
  select l.id, v.id into strict guest_log, visit from public.guest_logs l
    join public.guest_visits v on v.id = l.guest_visit_id
    join public.presence_events e on e.guest_log_id = l.id
    join public.presence_events h on h.resident_log_id = host_log
    where l.snapshot_guest_name = 'Accompanying Guest' and v.visit_status = 'checked_in'
      and l.host_resident_id = host and l.recording_method = 'self_service'
      and l.check_in_latitude is null and l.check_in_longitude is null
      and e.actor_id = owner and e.host_status = 'inside' and e.device_id = h.device_id
      and e.measured_at = h.measured_at and e.distance_meters = h.distance_meters;
  perform public.commit_presence(guard, 'guest_out', jsonb_build_object('rows', jsonb_build_array(
    jsonb_build_object('id', guest_log, 'guest_visit_id', visit, 'entry_status', 'checked_out')),
    'evidence', pg_temp.evidence(50)));
  if not exists (select 1 from public.guest_visits where id = visit and visit_status = 'completed') then
    raise exception 'Guard could not check out the accompanying guest';
  end if;
end $$;
rollback;
