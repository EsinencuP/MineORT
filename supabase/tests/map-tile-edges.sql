begin;

do $$
declare
  fixture_server uuid;
  before_change timestamptz;
  after_change timestamptz;
  shaded_version bigint;
begin
  insert into public.bridge_servers(name) values ('Atlas edge fixture') returning id into fixture_server;
  perform public.map_ingest_chunks(fixture_server, '[
    {"dim":"overworld","cx":0,"cz":-1,"codec":2,"version":1,"data":"YQ=="},
    {"dim":"overworld","cx":0,"cz":0,"codec":2,"version":7,"data":"YQ=="}
  ]'::jsonb);
  select dirty_at into before_change from public.map_regions
    where server_id = fixture_server and rx = 0 and rz = 0;
  if not public.map_store_tile(fixture_server, 'overworld', 0, 0, before_change, 'YQ==', 7) then
    raise exception 'test: initial tile was not stored';
  end if;
  perform public.map_ingest_chunks(fixture_server, '[
    {"dim":"overworld","cx":0,"cz":-1,"codec":2,"version":2,"data":"Yg=="}
  ]'::jsonb);
  select dirty_at into after_change from public.map_regions
    where server_id = fixture_server and rx = 0 and rz = 0 and dirty;
  if after_change is null or before_change = after_change then
    raise exception 'test: changed north edge did not invalidate the south tile';
  end if;
  if public.map_store_tile(fixture_server, 'overworld', 0, 0, before_change, 'YQ==', 7) then
    raise exception 'test: accepted a tile rendered before the edge changed';
  end if;
  if not public.map_store_tile(fixture_server, 'overworld', 0, 0, after_change, 'Yg==', 7) then
    raise exception 'test: refreshed tile was not stored';
  end if;
  select built_version into shaded_version from public.map_regions
    where server_id = fixture_server and rx = 0 and rz = 0;
  if shaded_version <> 8 then
    raise exception 'test: neighbour-only change did not get a new tile version';
  end if;

  -- the chunks move from the inbox into the packed region and are still recognised
  select dirty_at into before_change from public.map_regions where server_id = fixture_server and rx = 0 and rz = -1;
  if not public.map_store_tile(fixture_server, 'overworld', 0, -1, before_change, 'YQ==', 2, 'c3VyZmFjZQ==') then
    raise exception 'test: packed region was not stored';
  end if;
  if exists (select 1 from public.map_chunks where server_id = fixture_server and rz = -1)
    or not exists (select 1 from public.map_chunks where server_id = fixture_server and rz = 0) then
    raise exception 'test: wrong chunks left the inbox';
  end if;
  if exists (select 1 from public.map_ingest_chunks(fixture_server, '[
      {"dim":"overworld","cx":0,"cz":-1,"codec":2,"version":2,"data":"Yg=="}]'::jsonb) where out_stored)
    or (select dirty from public.map_regions where server_id = fixture_server and rx = 0 and rz = -1) then
    raise exception 'test: a repeated chunk was taken for a new one';
  end if;
  if (select count(*) from public.map_ingest_chunks(fixture_server, '[
      {"dim":"overworld","cx":0,"cz":-1,"codec":2,"version":3,"data":"Yg=="},
      {"dim":"overworld","cx":1,"cz":-1,"codec":2,"version":1,"data":"Yg=="}]'::jsonb) where out_stored) <> 2 then
    raise exception 'test: new chunks of a packed region were refused';
  end if;
end
$$;

rollback;
