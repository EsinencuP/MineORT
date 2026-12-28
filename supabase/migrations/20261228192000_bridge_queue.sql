-- Access decisions and the commands for the game server become one transaction.
-- Before: the site saved a decision, then built, signed and inserted the commands in further
-- requests, and a failure in between left a decision the server never heard of. Now the database
-- creates the commands itself; the site signs a command when the Bridge fetches it.

alter table public.server_actions
  alter column signed_payload drop not null,
  alter column signature drop not null,
  alter column sig_kid drop not null,
  add constraint server_actions_signed_together check (
    (signed_payload is null) = (signature is null) and (signature is null) = (sig_kid is null));

-- Set when the server reports an empty whitelist although it had confirmed players before.
alter table public.bridge_servers add column suspicious_snapshot_at timestamptz;
-- Reported by the plugin: without the whitelist anybody can join, whatever the site decides.
alter table public.bridge_servers add column whitelist_enabled boolean;

create index server_actions_open_nick_idx on public.server_actions (server_id, type, lower(args ->> 'nickname'))
  where status in ('queued', 'leased', 'failed_retryable');
create index server_actions_recent_idx on public.server_actions (created_at desc);

-- ---- creating commands ----

create function public.enqueue_action(
  p_server uuid, p_user uuid, p_type text, p_args jsonb, p_retry_of uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  issued timestamptz := date_trunc('second', clock_timestamp()); -- the signed text has whole seconds
  aid uuid := gen_random_uuid();
begin
  if p_type not in ('whitelist.add', 'whitelist.remove', 'player.kick') then
    raise exception 'action type not allowed: %', p_type using errcode = '22023';
  end if;
  -- clock_timestamp: commands of one decision keep their order
  insert into public.server_actions (id, server_id, user_id, type, args, issued_at, expires_at, retry_of, created_at)
  values (aid, p_server, p_user, p_type, p_args, issued,
          case p_type when 'whitelist.add' then issued + interval '24 hours'
                      when 'player.kick' then issued + interval '10 minutes' end, -- a removal never expires
          p_retry_of, clock_timestamp());
  return aid;
end $$;

create function public.has_open_action(p_server uuid, p_type text, p_nick text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.server_actions a
     where a.server_id = p_server and a.type = p_type and lower(a.args ->> 'nickname') = lower(p_nick)
       and a.status in ('queued', 'leased', 'failed_retryable'));
$$;

-- Takes a nickname off every server and disconnects the player.
create function public.queue_access_revocation(p_user uuid, p_nick text, p_reason text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  s record;
  n integer := 0;
begin
  if p_nick is null then return 0; end if;
  -- an admission that no server has taken yet must not arrive after the removal
  update public.server_actions set status = 'cancelled', finished_at = now()
   where user_id = p_user and type = 'whitelist.add' and status in ('queued', 'failed_retryable');
  for s in select id from public.bridge_servers order by created_at loop
    if not public.has_open_action(s.id, 'whitelist.remove', p_nick) then
      perform public.enqueue_action(s.id, p_user, 'whitelist.remove', jsonb_build_object('nickname', p_nick, 'reason', p_reason));
      n := n + 1;
    end if;
    perform public.enqueue_action(s.id, p_user, 'player.kick', jsonb_build_object('nickname', p_nick, 'reason', p_reason));
    n := n + 1;
  end loop;
  return n;
end $$;

-- Who may be on the server right now, by the state of the database (invariant I-02).
create function public.admitted_nickname(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select i.nickname
    from public.users u
    join public.access_memberships m on m.user_id = u.id and m.status = 'approved'
    join public.minecraft_identities i on i.user_id = u.id and i.binding_status in ('reserved', 'confirmed')
   where u.id = p_user and u.account_status = 'active';
$$;

-- Makes the servers follow an admission. Safe to call any number of times; does nothing for a
-- player who is not admitted. Returns the number of whitelist.add commands created.
create function public.sync_player_access(p_user uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  nick text;
  old_nick text;
  s record;
  n integer := 0;
begin
  perform pg_advisory_xact_lock(hashtext('player_access:' || p_user::text));
  nick := public.admitted_nickname(p_user);
  if nick is null then return 0; end if;
  if exists (select 1 from public.whitelist_entries w
              where w.user_id = p_user and w.desired = 'on' and w.applied_state = 'applied' and w.nickname = nick) then
    return 0;
  end if;

  -- a removal that has not started belongs to an earlier decision
  update public.server_actions set status = 'cancelled', finished_at = now()
   where user_id = p_user and type in ('whitelist.remove', 'player.kick') and status in ('queued', 'failed_retryable')
     and lower(args ->> 'nickname') = lower(nick);

  select w.nickname into old_nick from public.whitelist_entries w where w.user_id = p_user and lower(w.nickname) <> lower(nick);
  -- never take a nickname off the server if it now belongs to somebody else
  if old_nick is not null and (
       exists (select 1 from public.minecraft_identities i
                where i.user_id <> p_user and i.binding_status in ('reserved', 'confirmed') and lower(i.nickname) = lower(old_nick))
    or exists (select 1 from public.whitelist_entries w
                where w.user_id <> p_user and w.desired = 'on' and lower(w.nickname) = lower(old_nick))) then
    old_nick := null;
  end if;

  insert into public.whitelist_entries (user_id, nickname, desired, applied_state)
  values (p_user, nick, 'on', 'pending')
  on conflict (user_id) do update
     set nickname = excluded.nickname, desired = 'on', applied_state = 'pending', updated_at = now();

  for s in select id from public.bridge_servers order by created_at loop
    if old_nick is not null and not public.has_open_action(s.id, 'whitelist.remove', old_nick) then
      perform public.enqueue_action(s.id, p_user, 'whitelist.remove', jsonb_build_object('nickname', old_nick, 'reason', 'nickname_changed'));
    end if;
    if not public.has_open_action(s.id, 'whitelist.add', nick) then
      perform public.enqueue_action(s.id, p_user, 'whitelist.add', jsonb_build_object('nickname', nick));
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

-- ---- the decisions, now with their commands ----
-- The bodies are the current ones; the only change is the call of sync_player_access or
-- queue_access_revocation.

create or replace function public.redeem_invitation(p_user uuid, p_token_hash text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  inv public.invitations%rowtype;
  rid uuid;
  mid uuid;
begin
  perform public.assert_active_user(p_user);
  if not public.rules_accepted(p_user) then
    raise exception 'rules_required' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.access_memberships
              where user_id = p_user and status in ('pending', 'approved', 'suspended')) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;

  select * into inv from public.invitations where token_hash = p_token_hash for update;
  if not found then raise exception 'invitation_invalid' using errcode = 'P0001'; end if;
  if inv.status = 'revoked' then raise exception 'invitation_revoked' using errcode = 'P0001'; end if;
  if inv.expires_at <= now() then raise exception 'invitation_expired' using errcode = 'P0001'; end if;
  if inv.used_count >= inv.max_uses then raise exception 'invitation_exhausted' using errcode = 'P0001'; end if;

  insert into public.invitation_redemptions (invitation_id, user_id) values (inv.id, p_user) returning id into rid;
  update public.invitations set used_count = used_count + 1 where id = inv.id;
  insert into public.access_memberships (user_id, status, source_redemption_id, decided_at)
  values (p_user, 'approved', rid, now()) returning id into mid;
  perform public.write_audit(p_user, 'invitation.redeemed',
    jsonb_build_object('invitation_id', inv.id, 'membership_id', mid));
  perform public.sync_player_access(p_user);
  return mid;
end $$;

create or replace function public.decide_application(p_actor uuid, p_application uuid, p_decision text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  app public.applications%rowtype;
begin
  perform public.assert_active_role(p_actor, array['moderator', 'admin']);
  if p_decision not in ('approve', 'reject') then
    raise exception 'bad_decision' using errcode = 'P0001';
  end if;
  if p_decision = 'reject' and (p_reason is null or length(btrim(p_reason)) = 0) then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  select * into app from public.applications where id = p_application for update;
  if not found then raise exception 'application_not_found' using errcode = 'P0001'; end if;
  if app.status <> 'pending' then raise exception 'already_decided' using errcode = 'P0001'; end if;

  update public.applications
     set status = case p_decision when 'approve' then 'approved' else 'rejected' end,
         decided_by = p_actor, decided_at = now(), decision_reason = nullif(btrim(p_reason), '')
   where id = app.id;
  if p_decision = 'approve' then
    insert into public.access_memberships (user_id, status, source_application_id, decided_at)
    values (app.user_id, 'approved', app.id, now())
    on conflict do nothing;
    perform public.sync_player_access(app.user_id);
  end if;
  perform public.write_audit(p_actor,
    'application.' || case p_decision when 'approve' then 'approved' else 'rejected' end,
    jsonb_build_object('application_id', app.id, 'user_id', app.user_id, 'reason', nullif(btrim(p_reason), '')));
end $$;

create or replace function public.reserve_nickname(p_user uuid, p_nick text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  own record;
  had_own boolean;
  nid uuid;
begin
  perform public.assert_active_user(p_user);
  if p_nick is null or p_nick !~ '^[A-Za-z0-9_]{3,16}$' then
    raise exception 'nick_invalid_format' using errcode = 'P0001';
  end if;

  select * into own from public.minecraft_identities
   where user_id = p_user and binding_status in ('reserved', 'confirmed');
  had_own := found;
  if had_own and lower(own.nickname) = lower(p_nick) then
    return own.id;
  end if;
  if had_own and (own.binding_status = 'confirmed' or exists (
       select 1 from public.access_memberships m
        where m.user_id = p_user and m.status in ('approved', 'suspended'))) then
    raise exception 'nick_locked' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.minecraft_identities
              where lower(nickname) = lower(p_nick) and user_id <> p_user
                and binding_status in ('reserved', 'confirmed')) then
    raise exception 'nick_taken' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.minecraft_identities
              where lower(nickname) = lower(p_nick) and user_id <> p_user
                and binding_status = 'released' and has_game_history
                and quarantine_until is not null and quarantine_until > now()) then
    raise exception 'nick_quarantined' using errcode = 'P0001';
  end if;

  if had_own then
    update public.minecraft_identities set binding_status = 'released', released_at = now()
     where id = own.id;
  end if;
  begin
    insert into public.minecraft_identities (user_id, nickname) values (p_user, p_nick) returning id into nid;
  exception when unique_violation then
    raise exception 'nick_taken' using errcode = 'P0001';
  end;
  -- an invitation can be redeemed before the nickname is chosen: access starts here then
  perform public.sync_player_access(p_user);
  return nid;
end $$;

create or replace function public.admin_set_account_status(
  p_actor uuid, p_user uuid, p_action text, p_reason text, p_until timestamptz, p_tg_hash text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u public.users%rowtype;
  nick text;
  restored boolean := false;
begin
  perform public.assert_active_role(p_actor, array['admin']);
  if p_action not in ('suspend', 'ban', 'unban') then raise exception 'bad_action' using errcode = 'P0001'; end if;
  if p_actor = p_user then raise exception 'cannot_target_self' using errcode = 'P0001'; end if;
  select * into u from public.users where id = p_user for update;
  if not found then raise exception 'user_not_found' using errcode = 'P0001'; end if;
  if u.account_status = 'deleted' then raise exception 'user_deleted' using errcode = 'P0001'; end if;

  if p_action in ('suspend', 'ban') then
    if p_reason is null or length(btrim(p_reason)) = 0 then raise exception 'reason_required' using errcode = 'P0001'; end if;
    if p_action = 'suspend' and u.account_status <> 'active' then raise exception 'bad_transition' using errcode = 'P0001'; end if;
    if p_action = 'ban' and u.account_status not in ('active', 'suspended') then raise exception 'bad_transition' using errcode = 'P0001'; end if;

    update public.users
       set account_status = case p_action when 'ban' then 'banned' else 'suspended' end,
           banned_until = case when p_action = 'ban' then p_until end,
           restriction_reason = btrim(p_reason), restricted_at = now(), updated_at = now()
     where id = p_user;
    update public.user_sessions set revoked_at = now() where user_id = p_user and revoked_at is null;
    update public.whitelist_entries set desired = 'off', applied_state = 'pending', updated_at = now() where user_id = p_user;
    update public.access_memberships
       set status = case p_action when 'ban' then 'revoked' else 'suspended' end,
           revoke_reason = case p_action when 'ban' then 'banned' else 'suspended' end
     where user_id = p_user and status in ('pending', 'approved', 'suspended');
    if p_action = 'ban' then
      nick := public.release_nickname(p_user, p_until);
      if p_tg_hash is not null then
        insert into public.deletion_tombstones (telegram_id_hash, banned, ban_until, purge_after)
        values (p_tg_hash, true, p_until, null)
        on conflict (telegram_id_hash) do update set banned = true, ban_until = excluded.ban_until, purge_after = null;
      end if;
    else
      select nickname into nick from public.minecraft_identities
       where user_id = p_user and binding_status in ('reserved', 'confirmed');
    end if;
    perform public.queue_access_revocation(p_user, nick, case p_action when 'ban' then 'banned' else 'suspended' end);
  else
    if u.account_status not in ('banned', 'suspended') then raise exception 'bad_transition' using errcode = 'P0001'; end if;
    update public.users
       set account_status = 'active', banned_until = null, restriction_reason = null, restricted_at = null, updated_at = now()
     where id = p_user;
    if p_tg_hash is not null then
      update public.deletion_tombstones set banned = false, ban_until = null, purge_after = now() + interval '30 days'
       where telegram_id_hash = p_tg_hash;
    end if;
    -- a suspension is lifted completely; a ban leaves admission revoked (re-admission is a separate decision, OD-48)
    update public.access_memberships set status = 'approved', revoke_reason = null
     where user_id = p_user and status = 'suspended';
    restored := found;
    if restored then
      perform public.sync_player_access(p_user);
    end if;
    select nickname into nick from public.minecraft_identities
     where user_id = p_user and binding_status in ('reserved', 'confirmed');
  end if;

  perform public.write_audit(p_actor, 'user.' || case p_action when 'suspend' then 'suspended' when 'ban' then 'banned' else 'unbanned' end,
    jsonb_build_object('user_id', p_user, 'reason', nullif(btrim(coalesce(p_reason, '')), ''), 'until', p_until));
  return jsonb_build_object('nickname', nick, 'restored', restored);
end $$;

create or replace function public.delete_account(p_user uuid, p_actor uuid, p_tg_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u public.users%rowtype;
  nick text;
  until_ts timestamptz;
begin
  select * into u from public.users where id = p_user for update;
  if not found then raise exception 'user_not_found' using errcode = 'P0001'; end if;
  if u.account_status = 'deleted' then return jsonb_build_object('nickname', null, 'already', true); end if;

  if p_actor = p_user then
    if u.account_status in ('banned', 'suspended') then
      raise exception 'delete_forbidden_banned' using errcode = 'P0001'; -- no ban evasion by deleting
    end if;
  else
    perform public.assert_active_role(p_actor, array['admin']);
  end if;

  until_ts := u.banned_until;
  if p_tg_hash is not null then
    insert into public.deletion_tombstones (telegram_id_hash, banned, ban_until, purge_after)
    values (p_tg_hash, u.account_status = 'banned', case when u.account_status = 'banned' then until_ts end,
            case when u.account_status = 'banned' and until_ts is null then null
                 when u.account_status = 'banned' then greatest(until_ts, now() + interval '30 days')
                 else now() + interval '30 days' end)
    on conflict (telegram_id_hash) do update
      set banned = excluded.banned or public.deletion_tombstones.banned,
          ban_until = excluded.ban_until, purge_after = excluded.purge_after, deleted_at = now();
  end if;

  update public.user_sessions set revoked_at = now() where user_id = p_user and revoked_at is null;
  update public.whitelist_entries set desired = 'off', applied_state = 'pending', updated_at = now() where user_id = p_user;
  update public.access_memberships set status = 'revoked', revoke_reason = 'account_deleted'
   where user_id = p_user and status in ('pending', 'approved', 'suspended');
  nick := public.release_nickname(p_user, until_ts);
  perform public.queue_access_revocation(p_user, nick, 'account_deleted');
  delete from public.telegram_identities where user_id = p_user;
  update public.users
     set account_status = 'deleted', deleted_at = now(), display_name = null, updated_at = now()
   where id = p_user;
  perform public.write_audit(p_actor, 'user.deleted', jsonb_build_object('user_id', p_user, 'by_admin', p_actor <> p_user));
  return jsonb_build_object('nickname', nick, 'already', false);
end $$;

-- ---- fetching commands ----

-- Same rules as before; the result is now ordered, so a removal is applied before the kick.
create or replace function public.lease_actions(p_server uuid, p_max integer)
returns setof public.server_actions
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.bridge_servers where id = p_server and status = 'paused') then
    return;
  end if;

  with e as (
    update public.server_actions
       set status = 'expired', finished_at = now()
     where server_id = p_server and status in ('queued', 'failed_retryable')
       and expires_at is not null and expires_at <= now()
    returning id, type, user_id
  )
  update public.whitelist_entries w set applied_state = 'failed', updated_at = now()
    from e where e.type = 'whitelist.add' and e.user_id is not null and w.user_id = e.user_id
      and w.desired = 'on' and w.applied_state <> 'applied';

  update public.server_actions a
     set status = case when a.attempt >= 8 and not public.is_revocation(a.type) then 'failed' else 'failed_retryable' end,
         next_attempt_at = now() + make_interval(secs => public.backoff_seconds(a.attempt)),
         error_code = 'ERR_LEASE_EXPIRED',
         finished_at = case when a.attempt >= 8 and not public.is_revocation(a.type) then now() else null end
   where a.server_id = p_server and a.status = 'leased' and a.lease_until <= now();

  return query
  with due as (
    select a.id from public.server_actions a
     where a.server_id = p_server and a.status in ('queued', 'failed_retryable') and a.next_attempt_at <= now()
       and not exists (
         select 1 from public.server_actions o
          where o.server_id = a.server_id and o.id <> a.id and o.type like 'whitelist.%' and a.type like 'whitelist.%'
            and lower(o.args ->> 'nickname') = lower(a.args ->> 'nickname')
            and o.status in ('queued', 'leased', 'failed_retryable') and o.created_at < a.created_at)
     order by a.created_at
     limit greatest(1, least(p_max, 20))
     for update skip locked
  ), upd as (
    update public.server_actions a
       set status = 'leased', attempt = a.attempt + 1, lease_until = now() + interval '30 seconds'
      from due where a.id = due.id
    returning a.*
  ), att as (
    insert into public.server_action_attempts (action_id, attempt, status)
    select upd.id, upd.attempt, 'leased' from upd
  )
  select * from upd order by upd.created_at;
end $$;

-- Keeps the signature of the first fetch: a repeated fetch hands out exactly the same bytes.
create function public.store_action_signature(p_action uuid, p_payload text, p_signature text, p_kid text)
returns void
language sql security definer set search_path = '' as $$
  update public.server_actions set signed_payload = p_payload, signature = p_signature, sig_kid = p_kid
   where id = p_action and signature is null;
$$;

-- ---- reconciliation (protocol, section 5) ----

-- p_entries: [{"nickname": "...", "uuid": "..."}] = what the server really has.
create function public.bridge_reconcile(p_server uuid, p_entries jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  drifted integer := 0;
  queued integer := 0;
  strangers integer := 0;
  snap text[] := array(select lower(e ->> 'nickname') from jsonb_array_elements(p_entries) e);
begin
  if exists (select 1 from public.bridge_servers where id = p_server and status = 'paused') then
    return jsonb_build_object('paused', true);
  end if;
  -- An empty list from a server that had confirmed players is a broken plugin or a lost file, not
  -- a decision: change nothing and let an administrator look (admin_resync_server sends the list).
  if cardinality(snap) = 0 and exists (
       select 1 from public.whitelist_entries where desired = 'on' and applied_state = 'applied') then
    update public.bridge_servers set suspicious_snapshot_at = now(), last_reconcile_at = now() where id = p_server;
    return jsonb_build_object('suspicious', true);
  end if;

  -- B: wanted and present
  update public.whitelist_entries w
     set applied_state = 'applied', applied_at = now(), updated_at = now()
   where w.desired = 'on' and w.applied_state <> 'applied' and lower(w.nickname) = any (snap)
     and not exists (select 1 from public.server_actions a
                      where a.user_id = w.user_id and a.type = 'whitelist.add' and a.server_id <> p_server
                        and a.status in ('queued', 'leased', 'failed_retryable'));

  -- A: wanted and missing. Only players who are admitted at this moment are added.
  for r in
    select w.user_id, w.nickname, w.applied_state from public.whitelist_entries w
     where w.desired = 'on' and lower(w.nickname) <> all (snap)
       and lower(public.admitted_nickname(w.user_id)) = lower(w.nickname)
  loop
    if r.applied_state = 'applied' then
      update public.whitelist_entries set applied_state = 'drift', updated_at = now() where user_id = r.user_id;
      drifted := drifted + 1;
    end if;
    if not public.has_open_action(p_server, 'whitelist.add', r.nickname)
       and not public.has_open_action(p_server, 'whitelist.remove', r.nickname) then
      perform public.enqueue_action(p_server, r.user_id, 'whitelist.add', jsonb_build_object('nickname', r.nickname));
      queued := queued + 1;
    end if;
  end loop;

  -- C-1: our own removal did not happen. Five at a time, the rest follow in the next run.
  for r in
    select w.user_id, w.nickname from public.whitelist_entries w
     where w.desired = 'off' and lower(w.nickname) = any (snap)
       and not exists (select 1 from public.whitelist_entries o where o.desired = 'on' and lower(o.nickname) = lower(w.nickname))
       and not public.has_open_action(p_server, 'whitelist.remove', w.nickname)
     order by w.updated_at limit 5
  loop
    perform public.enqueue_action(p_server, r.user_id, 'whitelist.remove', jsonb_build_object('nickname', r.nickname, 'reason', 'access_revoked'));
    update public.whitelist_entries set applied_state = 'drift', updated_at = now() where user_id = r.user_id;
    drifted := drifted + 1;
    queued := queued + 1;
  end loop;

  -- C-2: somebody the site does not know. Never removed automatically; an ignored one stays ignored.
  insert into public.whitelist_drift (server_id, nickname, mc_uuid)
    select p_server, s.nickname, s.uuid from jsonb_to_recordset(p_entries) s(nickname text, uuid uuid)
     where not exists (select 1 from public.whitelist_entries w where lower(w.nickname) = lower(s.nickname))
       and not exists (select 1 from public.whitelist_drift d
                        where d.server_id = p_server and lower(d.nickname) = lower(s.nickname) and d.resolution in ('open', 'ignored'))
  on conflict do nothing;
  get diagnostics strangers = row_count;
  -- gone from the server or known by now: nothing left to decide
  update public.whitelist_drift d set resolution = 'resolved'
   where d.server_id = p_server and d.resolution = 'open'
     and (lower(d.nickname) <> all (snap)
          or exists (select 1 from public.whitelist_entries w where lower(w.nickname) = lower(d.nickname)));

  update public.bridge_servers set last_reconcile_at = now(), suspicious_snapshot_at = null where id = p_server;
  return jsonb_build_object('drift_unknown', strangers, 'drift', drifted, 'queued', queued);
end $$;

-- ---- administrator tools ----

-- A failed or expired command is repeated as a new one; the old one stays in the history.
create function public.admin_retry_action(p_actor uuid, p_action uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  a public.server_actions%rowtype;
  nid uuid;
begin
  perform public.assert_active_role(p_actor, array['admin']);
  select * into a from public.server_actions where id = p_action for update;
  if not found then raise exception 'action_not_found' using errcode = 'P0001'; end if;
  if a.status not in ('failed', 'expired') or exists (select 1 from public.server_actions where retry_of = a.id) then
    raise exception 'action_not_retryable' using errcode = 'P0001';
  end if;
  -- an old admission must not come back after the player lost access
  if a.type = 'whitelist.add' and a.user_id is not null
     and lower(public.admitted_nickname(a.user_id)) is distinct from lower(a.args ->> 'nickname') then
    raise exception 'action_outdated' using errcode = 'P0001';
  end if;
  if a.type like 'whitelist.%' and public.has_open_action(a.server_id, a.type, a.args ->> 'nickname') then
    raise exception 'action_not_retryable' using errcode = 'P0001';
  end if;
  nid := public.enqueue_action(a.server_id, a.user_id, a.type, a.args, a.id);
  if a.type = 'whitelist.add' then
    update public.whitelist_entries set applied_state = 'pending', updated_at = now()
     where user_id = a.user_id and desired = 'on' and applied_state = 'failed';
  end if;
  perform public.write_audit(p_actor, 'bridge.action_retried', jsonb_build_object('action_id', a.id, 'new_action_id', nid, 'type', a.type));
  return nid;
end $$;

-- 'remove' takes the unknown player off the server, 'ignore' accepts the difference for good.
create function public.admin_resolve_drift(p_actor uuid, p_drift uuid, p_decision text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d public.whitelist_drift%rowtype;
begin
  perform public.assert_active_role(p_actor, array['admin']);
  if p_decision not in ('remove', 'ignore') then raise exception 'bad_decision' using errcode = 'P0001'; end if;
  select * into d from public.whitelist_drift where id = p_drift for update;
  if not found or d.resolution <> 'open' then raise exception 'drift_not_open' using errcode = 'P0001'; end if;
  if p_decision = 'remove' then
    if exists (select 1 from public.whitelist_entries w where lower(w.nickname) = lower(d.nickname) and w.desired = 'on') then
      raise exception 'drift_not_open' using errcode = 'P0001'; -- admitted in the meantime
    end if;
    if not public.has_open_action(d.server_id, 'whitelist.remove', d.nickname) then
      perform public.enqueue_action(d.server_id, null, 'whitelist.remove', jsonb_build_object('nickname', d.nickname, 'reason', 'not_admitted'));
    end if;
    perform public.enqueue_action(d.server_id, null, 'player.kick', jsonb_build_object('nickname', d.nickname, 'reason', 'not_admitted'));
  end if;
  update public.whitelist_drift set resolution = case p_decision when 'remove' then 'resolved' else 'ignored' end where id = d.id;
  perform public.write_audit(p_actor, 'bridge.drift_' || p_decision, jsonb_build_object('server_id', d.server_id, 'nickname', d.nickname));
end $$;

-- Sends the whole list again: a new server, or one that lost its whitelist file.
create function public.admin_resync_server(p_actor uuid, p_server uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  n integer := 0;
begin
  perform public.assert_active_role(p_actor, array['admin']);
  if not exists (select 1 from public.bridge_servers where id = p_server) then
    raise exception 'server_not_found' using errcode = 'P0001';
  end if;
  for r in
    select m.user_id, public.admitted_nickname(m.user_id) as nick
      from public.access_memberships m where m.status = 'approved'
  loop
    continue when r.nick is null;
    insert into public.whitelist_entries (user_id, nickname, desired, applied_state)
    values (r.user_id, r.nick, 'on', 'pending') on conflict (user_id) do nothing;
    if not public.has_open_action(p_server, 'whitelist.add', r.nick)
       and not public.has_open_action(p_server, 'whitelist.remove', r.nick) then
      perform public.enqueue_action(p_server, r.user_id, 'whitelist.add', jsonb_build_object('nickname', r.nick));
      n := n + 1;
    end if;
  end loop;
  update public.bridge_servers set suspicious_snapshot_at = null where id = p_server;
  perform public.write_audit(p_actor, 'bridge.whitelist_resent', jsonb_build_object('server_id', p_server, 'commands', n));
  return n;
end $$;

-- Servers and keys. The secret itself never reaches the database, only its ciphertext.
create function public.admin_create_bridge_server(p_actor uuid, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  perform public.assert_active_role(p_actor, array['admin']);
  if length(btrim(coalesce(p_name, ''))) not between 1 and 60 then raise exception 'server_name_invalid' using errcode = 'P0001'; end if;
  insert into public.bridge_servers (name) values (btrim(p_name)) returning id into sid;
  perform public.write_audit(p_actor, 'bridge.server_created', jsonb_build_object('server_id', sid, 'name', btrim(p_name)));
  return sid;
end $$;

create function public.admin_issue_bridge_key(p_actor uuid, p_server uuid, p_slot text, p_key_id text, p_secret_enc text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_active_role(p_actor, array['admin']);
  if not exists (select 1 from public.bridge_servers where id = p_server) then
    raise exception 'server_not_found' using errcode = 'P0001';
  end if;
  begin
    insert into public.bridge_keys (key_id, server_id, slot, secret_enc) values (p_key_id, p_server, p_slot, p_secret_enc);
  exception when unique_violation then
    raise exception 'key_slot_busy' using errcode = 'P0001';
  end;
  perform public.write_audit(p_actor, 'bridge.key_issued', jsonb_build_object('server_id', p_server, 'key_id', p_key_id, 'slot', p_slot));
end $$;

create function public.admin_revoke_bridge_key(p_actor uuid, p_key_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  perform public.assert_active_role(p_actor, array['admin']);
  update public.bridge_keys set status = 'revoked', revoked_at = now()
   where key_id = p_key_id and status = 'active' returning server_id into sid;
  if sid is null then raise exception 'key_not_active' using errcode = 'P0001'; end if;
  perform public.write_audit(p_actor, 'bridge.key_revoked', jsonb_build_object('server_id', sid, 'key_id', p_key_id));
end $$;

create function public.admin_pause_server(p_actor uuid, p_server uuid, p_paused boolean, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_active_role(p_actor, array['admin']);
  if p_paused and length(btrim(coalesce(p_reason, ''))) = 0 then raise exception 'reason_required' using errcode = 'P0001'; end if;
  -- 'offline' until the next heartbeat says otherwise
  update public.bridge_servers
     set status = case when p_paused then 'paused' else 'offline' end,
         paused_reason = case when p_paused then left(btrim(p_reason), 200) end
   where id = p_server and (status = 'paused') is distinct from p_paused;
  if not found then raise exception 'server_state_unchanged' using errcode = 'P0001'; end if;
  perform public.write_audit(p_actor, case when p_paused then 'bridge.server_paused' else 'bridge.server_resumed' end,
    jsonb_build_object('server_id', p_server, 'reason', nullif(btrim(coalesce(p_reason, '')), '')));
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'enqueue_action(uuid, uuid, text, jsonb, uuid)', 'has_open_action(uuid, text, text)',
    'queue_access_revocation(uuid, text, text)', 'admitted_nickname(uuid)', 'sync_player_access(uuid)',
    'store_action_signature(uuid, text, text, text)', 'bridge_reconcile(uuid, jsonb)',
    'admin_retry_action(uuid, uuid)', 'admin_resolve_drift(uuid, uuid, text)',
    'admin_pause_server(uuid, uuid, boolean, text)', 'admin_resync_server(uuid, uuid)',
    'admin_create_bridge_server(uuid, text)', 'admin_issue_bridge_key(uuid, uuid, text, text, text)',
    'admin_revoke_bridge_key(uuid, text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
