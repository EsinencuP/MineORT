-- An administrator empties the map from the game. Markers, names, areas and routes go the way every
-- deleted marker goes: off the map at once, out of the database after 30 days. With p_drawing the drawn
-- world of this server goes too, and the server sends it again.
create function public.map_clear(p_server uuid, p_actor uuid, p_drawing boolean) returns integer
language plpgsql set search_path = '' as $$
declare
  markers integer;
begin
  update public.map_markers set deleted_at = now() where deleted_at is null;
  get diagnostics markers = row_count;
  if p_drawing then
    -- the regions first: a batch of chunks that is being stored holds them, and its chunks go after it
    delete from public.map_regions where server_id = p_server;
    delete from public.map_chunks where server_id = p_server;
    delete from public.map_trail_points where server_id = p_server;
  end if;
  insert into public.audit_log (actor_id, action, details)
  values (p_actor, 'map.cleared', jsonb_build_object('server_id', p_server, 'markers', markers, 'drawing', p_drawing));
  return markers;
end $$;
revoke all on function public.map_clear(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.map_clear(uuid, uuid, boolean) to service_role;
