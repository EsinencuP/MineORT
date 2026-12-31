-- Emptying the map: the icons alone, then the drawn world of one server as well.
begin;
do $$
declare
  ann uuid := gen_random_uuid(); mine uuid; other uuid; n integer;
  chunk jsonb := '[{"dim":"overworld","cx":0,"cz":0,"codec":2,"version":7,"data":"YQ=="}]';
begin
  update public.map_markers set deleted_at = now() where deleted_at is null;
  insert into public.users(id, display_name) values (ann, 'Ann');
  insert into public.bridge_servers(name) values ('Clear me') returning id into mine;
  insert into public.bridge_servers(name) values ('Leave me') returning id into other;
  perform public.map_ingest_chunks(mine, chunk);
  perform public.map_ingest_chunks(other, chunk);
  insert into public.map_markers(author_id, kind, dim, x, z, name, icon, visibility) values
    (ann, 'point', 'overworld', 1, 1, 'Home', 'house', 'private'),
    (ann, 'label', 'nether', 2, 2, 'Lake', 'pin', 'public');

  if public.map_clear(mine, ann, false) <> 2 then raise exception 'test: not every marker was counted'; end if;
  if exists (select 1 from public.map_markers where deleted_at is null) then raise exception 'test: a marker stayed'; end if;
  if (select count(*) from public.map_markers where author_id = ann) <> 2 then raise exception 'test: markers cannot be restored'; end if;
  if not exists (select 1 from public.map_regions where server_id = mine) then raise exception 'test: the drawing went with the icons'; end if;

  if public.map_clear(mine, null, true) <> 0 then raise exception 'test: counted a removed marker'; end if;
  select count(*) into n from (select 1 from public.map_regions where server_id = mine
    union all select 1 from public.map_chunks where server_id = mine) x;
  if n <> 0 then raise exception 'test: the drawing stayed'; end if;
  if not exists (select 1 from public.map_chunks where server_id = other) then raise exception 'test: another server lost its map'; end if;
  if (select count(*) from public.audit_log where action = 'map.cleared' and details->>'server_id' = mine::text) <> 2 then
    raise exception 'test: no audit entry'; end if;

  -- the same chunk is new again
  if not (select out_stored from public.map_ingest_chunks(mine, chunk)) then raise exception 'test: the map cannot come back'; end if;
end $$;
rollback;
