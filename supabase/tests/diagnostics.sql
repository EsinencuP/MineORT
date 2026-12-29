-- Events that the site refused, and a player who leaves the game account.
begin;
do $$
declare
  ann uuid := gen_random_uuid(); srv uuid; game uuid := gen_random_uuid(); code text; ident uuid;
begin
  insert into public.users(id, display_name, site_role) values (ann, 'Ann', 'player');
  insert into public.access_memberships(user_id, status, decided_at) values (ann, 'approved', now());
  insert into public.bridge_servers(name) values ('Diagnostics') returning id into srv;
  insert into public.minecraft_identities(user_id, nickname, mc_uuid, binding_status, game_identity, has_game_history)
    values (ann, 'Ann_1', game, 'confirmed', 'confirmed', true) returning id into ident;

  perform public.bridge_keep_failures(srv, '[{"event_id":"a","type":"player.new"},{"event_id":"a","type":"player.new"},{"type":"x"},5]');
  perform public.bridge_keep_failures(srv, jsonb_build_array(jsonb_build_object('event_id', 'big', 'type', 'x', 'text', repeat('a', 9000))));
  if (select count(*) from public.bridge_event_failures where server_id = srv) <> 3 then raise exception 'what was kept'; end if;
  if (select payload from public.bridge_event_failures where event_id = 'big') <> '{}' then raise exception 'a large event'; end if;
  perform public.bridge_keep_failures(srv, (select jsonb_agg(jsonb_build_object('event_id', n::text, 'type', 'x')) from generate_series(1, 600) n));
  if (select count(*) from public.bridge_event_failures where server_id = srv) <> 500 then raise exception 'no limit'; end if;
  update public.bridge_event_failures set received_at = now() - interval '31 days' where server_id = srv;
  perform public.bridge_keep_failures(srv, '[]');
  if exists (select 1 from public.bridge_event_failures where server_id = srv) then raise exception 'kept for ever'; end if;

  insert into public.game_login_codes(id, identity_id, server_id, mc_uuid, code_hash, expires_at)
    values (gen_random_uuid(), ident, srv, game, 'x', now() + interval '5 minutes');
  perform public.unlink_game(ann);
  if (select out_state from public.bridge_login_states(jsonb_build_array(jsonb_build_object('uuid', game, 'nickname', 'Ann_1')))) <> 'unconfirmed' then
    raise exception 'still connected'; end if;
  if exists (select 1 from public.game_login_codes where identity_id = ident) then raise exception 'an old code works'; end if;
  if exists (select 1 from public.community_player(game)) then raise exception 'the game still finds the player'; end if;
  begin perform public.unlink_game(ann); code := 'ok'; exception when raise_exception then code := sqlerrm; end;
  if code <> 'identity_not_confirmed' then raise exception 'twice: %', code; end if;
  if (select count(*) from public.audit_log where action = 'identity.unlinked' and actor_id = ann) <> 1 then raise exception 'audit'; end if;
end $$;
rollback;
