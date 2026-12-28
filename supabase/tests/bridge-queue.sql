-- Decisions and their commands in one transaction; fetching order; reconciliation; admin tools.
begin;
create function pg_temp.kinds(p_user uuid) returns text language sql as $$
  select coalesce(string_agg(type || ':' || (args ->> 'nickname') || ':' || status, ' ' order by created_at), '-')
    from public.server_actions where user_id = p_user $$;
create function pg_temp.finish(p_server uuid) returns integer language plpgsql as $$
declare a record; n integer := 0;
begin
  for a in select * from public.lease_actions(p_server, 20) loop
    if public.record_action_result(p_server, a.id, a.attempt, 'succeeded', false, null, null) <> 'ok' then raise exception 'result refused'; end if;
    n := n + 1;
  end loop;
  return n;
end $$;
do $$
declare
  adm uuid := gen_random_uuid(); ann uuid := gen_random_uuid(); bob uuid := gen_random_uuid(); cid uuid := gen_random_uuid();
  srv uuid; rules uuid; app uuid; act record; out jsonb; got text; ids uuid[]; d uuid; n integer; h text;
begin
  delete from public.bridge_servers;
  insert into public.users(id, display_name, site_role) values (adm,'Admin','admin'),(ann,'Ann','player'),(bob,'Bob','player'),(cid,'Cid','player');
  insert into public.bridge_servers(name) values ('Queue') returning id into srv;
  select id into rules from public.rules_versions order by version_major desc, version_minor desc limit 1;
  if rules is null then
    insert into public.rules_versions(version_major, version_minor, body, published_by) values (1, 0, 'r', adm) returning id into rules;
  end if;
  insert into public.rules_acceptances(user_id, rules_version_id) values (ann, rules), (bob, rules), (cid, rules);

  -- approval of an application creates the command in the same transaction
  perform public.reserve_nickname(ann, 'Ann_1');
  if pg_temp.kinds(ann) <> '-' then raise exception 'approve: a reserved nickname alone gives no access'; end if;
  app := public.submit_application(ann, 'hi');
  perform public.decide_application(adm, app, 'approve', null);
  if pg_temp.kinds(ann) <> 'whitelist.add:Ann_1:queued' then raise exception 'approve: %', pg_temp.kinds(ann); end if;
  if public.sync_player_access(ann) <> 0 then raise exception 'approve: not idempotent'; end if;

  -- a command is signed once, and only as a whole
  select * into act from public.server_actions where user_id = ann;
  if act.signature is not null or act.expires_at <> act.issued_at + interval '24 hours' or act.issued_at <> date_trunc('second', act.issued_at) then
    raise exception 'enqueue: wrong times or already signed'; end if;
  perform public.store_action_signature(act.id, 'p1', 's1', 'k1');
  perform public.store_action_signature(act.id, 'p2', 's2', 'k2');
  if (select signed_payload || signature || sig_kid from public.server_actions where id = act.id) <> 'p1s1k1' then raise exception 'sign: replaced'; end if;
  n := pg_temp.finish(srv);
  if n <> 1 or (select applied_state from public.whitelist_entries where user_id = ann) <> 'applied' then raise exception 'approve: not applied'; end if;
  n := public.sync_player_access(ann);
  if n <> 0 or (select applied_state from public.whitelist_entries where user_id = ann) <> 'applied' then
    raise exception 'sync: must leave a confirmed player alone'; end if;

  -- an invitation redeemed before the nickname is chosen: access starts with the nickname
  h := 'token-' || bob;
  perform public.create_invitation(adm, h, 1);
  perform public.redeem_invitation(bob, h);
  if pg_temp.kinds(bob) <> '-' then raise exception 'invite: command without a nickname'; end if;
  perform public.reserve_nickname(bob, 'Bob_1');
  if pg_temp.kinds(bob) <> 'whitelist.add:Bob_1:queued' then raise exception 'invite: %', pg_temp.kinds(bob); end if;

  -- a suspension cancels the admission nobody has fetched, and removes before it kicks
  perform public.admin_set_account_status(adm, bob, 'suspend', 'check', null, null);
  if pg_temp.kinds(bob) <> 'whitelist.add:Bob_1:cancelled whitelist.remove:Bob_1:queued player.kick:Bob_1:queued' then raise exception 'suspend: %', pg_temp.kinds(bob); end if;
  select array_agg(id), string_agg(type, ',') into ids, got from public.lease_actions(srv, 20);
  if got <> 'whitelist.remove,player.kick' then raise exception 'lease order: %', got; end if;
  if (select args ->> 'reason' from public.server_actions where user_id = bob and type = 'player.kick') <> 'suspended' then raise exception 'kick reason'; end if;

  -- lifted while the removal is under way: it finishes first, then the admission follows
  perform public.admin_set_account_status(adm, bob, 'unban', null, null, null);
  if (select count(*) from public.lease_actions(srv, 20)) <> 0 then raise exception 'unban: the add overtook the removal'; end if;
  perform public.record_action_result(srv, ids[1], 1, 'succeeded', false, null, null);
  perform public.record_action_result(srv, ids[2], 1, 'succeeded', false, null, null);
  n := pg_temp.finish(srv);
  if n <> 1 or (select desired || applied_state from public.whitelist_entries where user_id = bob) <> 'onapplied' then raise exception 'unban: %', pg_temp.kinds(bob); end if;

  -- lifted before the server has fetched anything: nothing of the removal is left
  perform public.admin_set_account_status(adm, bob, 'suspend', 'again', null, null);
  perform public.admin_set_account_status(adm, bob, 'unban', null, null, null);
  select string_agg(type, ',') into got from public.lease_actions(srv, 20);
  if got <> 'whitelist.add' then raise exception 'quick unban: %', got; end if;
  update public.server_actions set status = 'succeeded' where status = 'leased'; -- the server did it

  -- ban and deletion
  perform public.admin_set_account_status(adm, ann, 'ban', 'grief', null, 'hash-q');
  if (select string_agg(type || coalesce(args ->> 'reason', ''), ',' order by created_at) from public.server_actions where user_id = ann and status = 'queued') <> 'whitelist.removebanned,player.kickbanned' then raise exception 'ban: %', pg_temp.kinds(ann); end if;
  if public.sync_player_access(ann) <> 0 then raise exception 'ban: sync let a banned player in'; end if;
  perform public.delete_account(bob, bob, null);
  if not exists (select 1 from public.server_actions where user_id = bob and type = 'player.kick' and args ->> 'reason' = 'account_deleted') then raise exception 'delete: no kick'; end if;

  -- a rolled back decision leaves no command behind
  perform public.reserve_nickname(cid, 'Cid_1');
  app := public.submit_application(cid, 'hi');
  begin
    perform public.decide_application(adm, app, 'approve', null);
    raise exception 'stop';
  exception when raise_exception then null;
  end;
  if pg_temp.kinds(cid) <> '-' or exists (select 1 from public.access_memberships where user_id = cid) then raise exception 'rollback: something stayed'; end if;
  perform public.decide_application(adm, app, 'approve', null);
  perform pg_temp.finish(srv);

  -- reconciliation: Cid is missing, Ann (banned) is still there, Stranger is unknown
  out := public.bridge_reconcile(srv, '[{"nickname":"ann_1"},{"nickname":"Stranger","uuid":null}]');
  if out <> '{"drift":2,"queued":2,"drift_unknown":1}' then raise exception 'reconcile: %', out; end if;
  if (select applied_state from public.whitelist_entries where user_id = cid) <> 'drift' then raise exception 'reconcile: missing player'; end if;
  out := public.bridge_reconcile(srv, '[{"nickname":"ann_1"},{"nickname":"Stranger","uuid":null}]');
  if out <> '{"drift":0,"queued":0,"drift_unknown":0}' then raise exception 'reconcile twice: %', out; end if;
  perform pg_temp.finish(srv);
  out := public.bridge_reconcile(srv, '[{"nickname":"Cid_1"},{"nickname":"Stranger","uuid":null}]');
  if out <> '{"drift":0,"queued":0,"drift_unknown":0}' or (select applied_state from public.whitelist_entries where user_id = cid) <> 'applied' then raise exception 'reconcile healed: %', out; end if;
  -- an empty snapshot from a server with confirmed players is suspicious: nothing changes until an administrator acts
  out := public.bridge_reconcile(srv, '[]');
  if out <> '{"suspicious":true}' or (select suspicious_snapshot_at from public.bridge_servers where id = srv) is null
     or exists (select 1 from public.server_actions where status = 'queued') then raise exception 'reconcile empty: %', out; end if;
  n := public.admin_resync_server(adm, srv);
  if n <> 1 or pg_temp.kinds(cid) not like '%whitelist.add:Cid_1:queued' then raise exception 'resync: % %', n, pg_temp.kinds(cid); end if;
  if public.admin_resync_server(adm, srv) <> 0 or (select suspicious_snapshot_at from public.bridge_servers where id = srv) is not null then raise exception 'resync twice'; end if;
  perform pg_temp.finish(srv);

  -- unknown player: ignored for good, or removed
  perform public.bridge_reconcile(srv, '[{"nickname":"Cid_1"},{"nickname":"Friend"},{"nickname":"Thief"}]');
  select id into d from public.whitelist_drift where nickname = 'Friend' and resolution = 'open';
  perform public.admin_resolve_drift(adm, d, 'ignore');
  out := public.bridge_reconcile(srv, '[{"nickname":"Cid_1"},{"nickname":"friend"},{"nickname":"Thief"}]');
  if (out ->> 'drift_unknown')::int <> 0 then raise exception 'drift: an ignored player came back'; end if;
  select id into d from public.whitelist_drift where nickname = 'Thief' and resolution = 'open';
  perform public.admin_resolve_drift(adm, d, 'remove');
  select string_agg(type || ':' || (args ->> 'nickname'), ',') into got from public.lease_actions(srv, 20);
  if got <> 'whitelist.remove:Thief,player.kick:Thief' then raise exception 'drift remove: %', got; end if;

  -- retry of a failed command; an outdated one is refused
  update public.whitelist_entries set applied_state = 'drift' where user_id = cid;
  update public.server_actions set status = 'cancelled' where status in ('queued', 'leased', 'failed_retryable');
  perform public.sync_player_access(cid);
  select * into act from public.lease_actions(srv, 20) limit 1;
  perform public.record_action_result(srv, act.id, act.attempt, 'failed', false, 'ERR_X', 'boom');
  if (select applied_state from public.whitelist_entries where user_id = cid) <> 'failed' then raise exception 'failed state'; end if;
  perform public.admin_retry_action(adm, act.id);
  n := 0;
  begin perform public.admin_retry_action(adm, act.id); exception when raise_exception then n := n + 1; end;
  begin perform public.admin_retry_action(cid, act.id); exception when raise_exception then n := n + 1; end;
  select * into act from public.lease_actions(srv, 20) limit 1;
  perform public.record_action_result(srv, act.id, act.attempt, 'failed', false, 'ERR_X', null);
  perform public.admin_set_account_status(adm, cid, 'ban', 'x', null, null);
  begin perform public.admin_retry_action(adm, act.id); exception when raise_exception then if sqlerrm = 'action_outdated' then n := n + 1; end if; end;
  if n <> 3 then raise exception 'retry: % of 3 refused', n; end if;

  -- keys: one active key per slot, everything in the audit log, administrators only
  d := public.admin_create_bridge_server(adm, ' Second ');
  perform public.admin_issue_bridge_key(adm, d, 'A', 'key1', 'enc');
  n := 0;
  begin perform public.admin_issue_bridge_key(adm, d, 'A', 'key2', 'enc'); exception when raise_exception then if sqlerrm = 'key_slot_busy' then n := n + 1; end if; end;
  begin perform public.admin_issue_bridge_key(cid, d, 'B', 'key3', 'enc'); exception when raise_exception then n := n + 1; end;
  perform public.admin_revoke_bridge_key(adm, 'key1');
  begin perform public.admin_revoke_bridge_key(adm, 'key1'); exception when raise_exception then if sqlerrm = 'key_not_active' then n := n + 1; end if; end;
  perform public.admin_issue_bridge_key(adm, d, 'A', 'key4', 'enc');
  if n <> 3 or (select count(*) from public.audit_log where actor_id = adm and action like 'bridge.key%') <> 3 then raise exception 'keys: %', n; end if;

  -- pause
  perform public.admin_pause_server(adm, srv, true, 'restore');
  select count(*) into n from public.lease_actions(srv, 20);
  if n <> 0 or public.bridge_reconcile(srv, '[]') <> '{"paused":true}' then raise exception 'pause: still working'; end if;
  perform public.admin_pause_server(adm, srv, false, null);
  if (select string_agg(type, ',') from public.lease_actions(srv, 20)) <> 'whitelist.remove,player.kick' then raise exception 'resume'; end if;
  begin perform public.enqueue_action(srv, null, 'op.give', '{}'); raise exception 'unknown type accepted'; exception when invalid_parameter_value then null; end;
end $$;
rollback;
