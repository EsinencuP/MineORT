-- Unattended upkeep: expired bans, retention periods, append-only logs, job records and alerts.
begin;
do $$
declare
  adm uuid := gen_random_uuid(); short_ban uuid := gen_random_uuid(); long_ban uuid := gen_random_uuid();
  forever uuid := gen_random_uuid(); gone uuid := gen_random_uuid(); srv uuid; act uuid; newer uuid;
  old_post uuid; new_post uuid; ev uuid; done jsonb; r text; n integer;
begin
  insert into public.users(id, display_name, site_role) values
    (adm,'Admin','admin'),(short_ban,'Short','player'),(long_ban,'Long','player'),(forever,'Forever','player'),(gone,'Gone','player');
  perform public.admin_set_account_status(adm, short_ban, 'ban', 'five minutes', now() + interval '5 minutes', 'hash-short');
  perform public.admin_set_account_status(adm, long_ban, 'ban', 'a week', now() + interval '7 days', 'hash-long');
  perform public.admin_set_account_status(adm, forever, 'ban', 'for ever', null, 'hash-forever');

  -- ban expiry
  perform public.maintenance_minute();
  if exists (select 1 from public.users where id in (short_ban, long_ban, forever) and account_status <> 'banned') then
    raise exception 'ban: lifted before its time'; end if;
  update public.users set banned_until = now() - interval '1 second' where id = short_ban;
  update public.deletion_tombstones set ban_until = now() - interval '1 second' where telegram_id_hash = 'hash-short';
  perform public.maintenance_minute();
  if (select account_status || coalesce(restriction_reason, '') from public.users where id = short_ban) <> 'active' then
    raise exception 'ban: an expired ban was not lifted'; end if;
  if (select count(*) from public.users where id in (long_ban, forever) and account_status = 'banned') <> 2 then
    raise exception 'ban: lifted somebody else'; end if;
  if public.tombstone_blocks('hash-short') or not public.tombstone_blocks('hash-long') or not public.tombstone_blocks('hash-forever') then
    raise exception 'ban: wrong tombstones'; end if;
  if (select count(*) from public.audit_log where action = 'user.unbanned' and actor_id is null
        and details->>'user_id' = short_ban::text and details->>'reason' = 'ban_expired') <> 1 then
    raise exception 'ban: no audit entry'; end if;

  -- retention: one row just inside and one just outside every period
  insert into public.security_events(type, ip, at) values
    ('t_fresh','10.0.0.1',now() - interval '29 days'),('t_ip','10.0.0.2',now() - interval '31 days'),('t_old','10.0.0.3',now() - interval '181 days');
  insert into public.audit_log(action, at) values ('t.keep', now() - interval '360 days'),('t.old', now() - interval '370 days');
  insert into public.user_sessions(user_id, token_hash, expires_at, created_at, ip) values
    (adm,'s-live',now() + interval '1 day',now() - interval '40 days','10.0.0.4'),
    (adm,'s-just',now() - interval '6 days',now() - interval '20 days','10.0.0.5'),
    (adm,'s-old',now() - interval '8 days',now() - interval '40 days',null),
    (gone,'s-gone',now() + interval '20 days',now(),'10.0.0.6');
  perform public.delete_account(gone, gone, 'hash-gone');
  insert into public.login_states(state_hash, nonce, code_verifier, expires_at) values
    ('l-new','n','c',now() - interval '6 days'),('l-old','n','c',now() - interval '8 days');
  insert into public.rate_limit_counters(key, window_start) values ('r-new',now() - interval '1 hour'),('r-old',now() - interval '25 hours');
  insert into public.bridge_servers(name) values ('Retention') returning id into srv;
  insert into public.server_events(server_id, event_id, type, occurred_at, received_at) values
    (srv,gen_random_uuid(),'t',now(),now() - interval '89 days'),(srv,gen_random_uuid(),'t',now(),now() - interval '91 days');
  insert into public.server_actions(id, server_id, type, args, status, issued_at, expires_at, signed_payload, signature, sig_kid, finished_at)
    values (gen_random_uuid(),srv,'whitelist.add','{}','failed',now(),now(),'p','s','k',now() - interval '370 days') returning id into act;
  insert into public.server_action_attempts(action_id, attempt, status) values (act, 1, 'failed');
  insert into public.server_actions(id, server_id, type, args, status, issued_at, expires_at, signed_payload, signature, sig_kid, retry_of)
    values (gen_random_uuid(),srv,'whitelist.add','{}','queued',now(),now(),'p','s','k',act) returning id into newer;
  insert into public.posts(author_id, kind, body, visibility, deleted_at) values (adm,'post','old','public',now() - interval '31 days') returning id into old_post;
  insert into public.posts(author_id, kind, body, visibility, deleted_at) values (adm,'post','new','public',now() - interval '29 days') returning id into new_post;
  insert into public.community_comments(target_type, target_id, author_id, body) values ('post',old_post,adm,'a'),('post',new_post,adm,'b');
  update public.deletion_tombstones set purge_after = now() - interval '1 second' where telegram_id_hash in ('hash-gone','hash-forever');

  done := public.purge_expired_data();
  if (select string_agg(type || coalesce(host(ip), '-'), ',' order by type) from public.security_events where type like 't\_%') <> 't_fresh10.0.0.1,t_ip-' then
    raise exception 'retention: security events %', done; end if;
  if (select string_agg(action, ',') from public.audit_log where action like 't.%') <> 't.keep' then raise exception 'retention: audit log'; end if;
  if (select string_agg(token_hash || coalesce(host(ip), '-'), ',' order by token_hash) from public.user_sessions where token_hash like 's-%') <> 's-just10.0.0.5,s-live-' then
    raise exception 'retention: sessions'; end if;
  if (select string_agg(state_hash, ',') from public.login_states where state_hash like 'l-%') <> 'l-new' then raise exception 'retention: login states'; end if;
  if (select string_agg(key, ',') from public.rate_limit_counters where key like 'r-%') <> 'r-new' then raise exception 'retention: rate limits'; end if;
  if (select count(*) from public.server_events where server_id = srv) <> 1 then raise exception 'retention: server events'; end if;
  if exists (select 1 from public.server_actions where id = act) or not exists (select 1 from public.server_actions where id = newer and retry_of is null) then
    raise exception 'retention: server actions'; end if;
  if exists (select 1 from public.posts where id = old_post) or not exists (select 1 from public.posts where id = new_post)
     or (select count(*) from public.community_comments where target_id in (old_post, new_post)) <> 1 then raise exception 'retention: posts'; end if;
  if exists (select 1 from public.deletion_tombstones where telegram_id_hash = 'hash-gone')
     or not exists (select 1 from public.deletion_tombstones where telegram_id_hash = 'hash-forever') then raise exception 'retention: tombstones'; end if;

  -- the logs still refuse every other change
  select id into ev from public.security_events where type = 't_fresh';
  n := 0;
  begin delete from public.security_events where id = ev; exception when insufficient_privilege then n := n + 1; end;
  begin update public.security_events set ip = null where id = ev; exception when insufficient_privilege then n := n + 1; end;
  begin update public.security_events set type = 'x' where type = 't_ip'; exception when insufficient_privilege then n := n + 1; end;
  begin delete from public.audit_log where action = 't.keep'; exception when insufficient_privilege then n := n + 1; end;
  begin update public.audit_log set details = '{"a":1}' where action = 't.keep'; exception when insufficient_privilege then n := n + 1; end;
  if n <> 5 then raise exception 'logs: % of 5 forbidden changes refused', n; end if;

  -- job records keep the last success when a run fails
  perform public.maintenance_daily();
  if (select last_error is not null or last_ok_at is null from public.job_runs where job = 'db_daily') then raise exception 'job: daily run not recorded'; end if;
  perform public.record_job_run('probe', null, null);
  perform public.record_job_run('probe', 'broken', null);
  if (select last_ok_at is null or last_error <> 'broken' from public.job_runs where job = 'probe') then raise exception 'job: failure not recorded'; end if;

  -- alerts: once, silence, repeat, all clear, again
  r := concat_ws(',', coalesce(public.claim_ops_alert('x', true), '-'), coalesce(public.claim_ops_alert('x', true), '-'));
  update public.ops_alerts set last_sent_at = now() - interval '13 hours' where key = 'x';
  r := concat_ws(',', r, coalesce(public.claim_ops_alert('x', true), '-'), coalesce(public.claim_ops_alert('x', false), '-'),
    coalesce(public.claim_ops_alert('x', false), '-'), coalesce(public.claim_ops_alert('x', true), '-'), coalesce(public.claim_ops_alert('never', false), '-'));
  if r <> 'raise,-,raise,clear,-,raise,-' then raise exception 'alerts: %', r; end if;
  if not public.record_app_error('f','m','/r',null) or public.record_app_error('f','m','/r',null)
     or (select count from public.app_errors where fingerprint = 'f') <> 2 then raise exception 'errors: grouping'; end if;
  perform public.call_site_job('/x'); -- no vault here: must do nothing quietly
end $$;
rollback;
