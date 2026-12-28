-- The one-time code of the first login, and what an administrator can change afterwards.
begin;
create function pg_temp.hash(p_id uuid, p_code text) returns text language sql as $$
  select encode(sha256(convert_to(p_id::text || ':' || p_code, 'UTF8')), 'hex') $$;
create function pg_temp.state(p_uuid uuid, p_nick text) returns text language sql as $$
  select out_state from public.bridge_login_states(jsonb_build_array(jsonb_build_object('uuid', p_uuid, 'nickname', p_nick))) $$;
do $$
declare
  adm uuid := gen_random_uuid(); ann uuid := gen_random_uuid(); bob uuid := gen_random_uuid(); cid uuid := gen_random_uuid();
  srv uuid; ann_id uuid; bob_id uuid; code uuid; game uuid := gen_random_uuid(); other uuid := gen_random_uuid(); got text; n integer;
begin
  insert into public.users(id, display_name, site_role) values (adm,'Admin','admin'),(ann,'Ann','player'),(bob,'Bob','player'),(cid,'Cid','player');
  insert into public.bridge_servers(name) values ('Login') returning id into srv;
  insert into public.minecraft_identities(user_id, nickname) values (ann, 'Ann_1') returning id into ann_id;
  insert into public.minecraft_identities(user_id, nickname) values (bob, 'Bob_1') returning id into bob_id;
  insert into public.minecraft_identities(user_id, nickname) values (cid, 'Cid_1');
  insert into public.access_memberships(user_id, status, decided_at) values (ann, 'approved', now()), (bob, 'approved', now());

  -- who is who
  if pg_temp.state(game, 'Ann_1') <> 'unconfirmed' then raise exception 'state: new player'; end if;
  if pg_temp.state(game, 'ann_1') <> 'unknown' then raise exception 'state: another spelling is another player'; end if;
  if pg_temp.state(game, 'Cid_1') <> 'unknown' then raise exception 'state: not admitted'; end if;

  if public.confirm_game_login(ann, '123456') <> 'game_code_expired' then raise exception 'code: accepted without a code'; end if;
  if public.confirm_game_login(cid, '123456') <> 'nick_required' then raise exception 'code: not admitted'; end if;

  code := gen_random_uuid();
  perform public.bridge_issue_login_code(code, srv, ann_id, game, pg_temp.hash(code, '123456'));
  -- the code of Ann is useless for Bob
  if public.confirm_game_login(bob, '123456') <> 'game_code_expired' then raise exception 'code: foreign code'; end if;
  if public.confirm_game_login(ann, '654321') <> 'game_code_wrong' then raise exception 'code: wrong code'; end if;
  if public.confirm_game_login(ann, '123456') <> 'ok' then raise exception 'code: right code refused'; end if;
  if public.confirm_game_login(ann, 'again') <> 'ok' then raise exception 'code: repeat'; end if;
  if pg_temp.state(game, 'Ann_1') <> 'confirmed' or pg_temp.state(other, 'Ann_1') <> 'mismatch' then raise exception 'state: after the code'; end if;
  if not exists (select 1 from public.minecraft_identities where id = ann_id and mc_uuid = game and binding_status = 'confirmed' and has_game_history) then
    raise exception 'code: identity not filled in'; end if;
  if (select count(*) from public.audit_log where action = 'identity.confirmed' and actor_id = ann) <> 1 then raise exception 'code: audit'; end if;

  -- the same game player cannot be bound twice, an old code dies with a new one, attempts are limited
  code := gen_random_uuid();
  perform public.bridge_issue_login_code(code, srv, bob_id, game, pg_temp.hash(code, '111111'));
  if public.confirm_game_login(bob, '111111') <> 'game_code_conflict' then raise exception 'code: one player for two nicknames'; end if;
  code := gen_random_uuid();
  perform public.bridge_issue_login_code(code, srv, bob_id, other, pg_temp.hash(code, '222222'));
  if (select count(*) from public.game_login_codes where identity_id = bob_id) <> 1 then raise exception 'code: the old one stayed'; end if;
  update public.game_login_codes set expires_at = now() where id = code;
  if public.confirm_game_login(bob, '222222') <> 'game_code_expired' then raise exception 'code: expired code accepted'; end if;
  code := gen_random_uuid();
  perform public.bridge_issue_login_code(code, srv, bob_id, other, pg_temp.hash(code, '333333'));
  got := public.confirm_game_login(bob, '000000'); got := public.confirm_game_login(bob, '000001');
  if public.confirm_game_login(bob, '333333') <> 'game_code_attempts' then raise exception 'code: no limit of attempts'; end if;

  -- reset: a new code is needed
  perform public.admin_reset_identity(adm, ann, 'lost password');
  if pg_temp.state(game, 'Ann_1') <> 'unconfirmed' then raise exception 'reset: still confirmed'; end if;
  n := 0;
  begin perform public.admin_reset_identity(adm, ann, 'again'); exception when raise_exception then if sqlerrm = 'identity_not_confirmed' then n := n + 1; end if; end;
  begin perform public.admin_reset_identity(ann, ann, 'me'); exception when raise_exception then n := n + 1; end;

  -- another nickname: the old one leaves the server and nobody else gets it for 90 days
  begin perform public.admin_change_nickname(adm, ann, 'bob_1', 'wish'); exception when raise_exception then if sqlerrm = 'nick_taken' then n := n + 1; end if; end;
  begin perform public.admin_change_nickname(adm, ann, 'Ann_1', 'wish'); exception when raise_exception then if sqlerrm = 'nick_unchanged' then n := n + 1; end if; end;
  if n <> 4 then raise exception 'admin: % of 4 refused', n; end if;
  perform public.sync_player_access(ann);
  update public.whitelist_entries set applied_state = 'applied' where user_id = ann;
  update public.server_actions set status = 'succeeded' where user_id = ann;
  perform public.admin_change_nickname(adm, ann, 'Ann_2', 'wish');
  select string_agg(type || ':' || (args ->> 'nickname'), ' ' order by created_at) into got from public.server_actions
   where user_id = ann and status = 'queued' and server_id = srv;
  if got <> 'whitelist.remove:Ann_1 whitelist.add:Ann_2' then raise exception 'rename: %', got; end if;
  if pg_temp.state(game, 'Ann_1') <> 'unknown' or pg_temp.state(game, 'Ann_2') <> 'unconfirmed' then raise exception 'rename: states'; end if;
  begin perform public.admin_change_nickname(adm, bob, 'Ann_1', 'wish'); raise exception 'rename: quarantine ignored';
  exception when raise_exception then if sqlerrm <> 'nick_quarantined' then raise; end if; end;
  -- a mistake can be taken back: the owner gets the old nickname again
  perform public.admin_change_nickname(adm, ann, 'Ann_1', 'back');
end $$;
rollback;
