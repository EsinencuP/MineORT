-- Unattended upkeep: expired bans end by themselves, personal data leaves on time, and the site
-- can tell that a background job has stopped. Periods come from docs/03-architecture/03-data-model.md, section 7.

-- ---- background jobs, errors and alerts ----

-- One row per job, overwritten by every run.
create table public.job_runs (
  job         text primary key check (length(job) between 1 and 40),
  last_run_at timestamptz not null default now(),
  last_ok_at  timestamptz,
  last_error  text,
  details     jsonb not null default '{}'::jsonb
);

-- Server errors, grouped. The site removes numbers, ids and quoted values before it stores a message.
create table public.app_errors (
  fingerprint   text primary key,
  message       text not null,
  route         text not null,
  digest        text,
  count         integer not null default 1,
  first_seen_at timestamptz not null default now(),
  last_seen_at  timestamptz not null default now()
);
create index app_errors_last_seen_idx on public.app_errors (last_seen_at desc);

-- Problems reported to the administrators, so that one outage is one message and not one per minute.
create table public.ops_alerts (
  key          text primary key,
  active       boolean not null default true,
  since        timestamptz not null default now(),
  last_sent_at timestamptz not null default now()
);

alter table public.job_runs   enable row level security;
alter table public.app_errors enable row level security;
alter table public.ops_alerts enable row level security;
revoke all on public.job_runs, public.app_errors, public.ops_alerts from anon, authenticated;

create function public.record_job_run(p_job text, p_error text, p_details jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.job_runs as j (job, last_ok_at, last_error, details)
  values (p_job, case when p_error is null then now() end, left(p_error, 500), coalesce(p_details, '{}'::jsonb))
  on conflict (job) do update
     set last_run_at = now(),
         last_ok_at = coalesce(excluded.last_ok_at, j.last_ok_at),
         last_error = excluded.last_error,
         details = excluded.details;
$$;

-- True when the error is new or has been quiet for a day: worth a message.
create function public.record_app_error(p_fingerprint text, p_message text, p_route text, p_digest text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  previous timestamptz;
begin
  select last_seen_at into previous from public.app_errors where fingerprint = p_fingerprint for update;
  insert into public.app_errors as e (fingerprint, message, route, digest)
  values (p_fingerprint, left(p_message, 300), left(p_route, 200), left(p_digest, 60))
  on conflict (fingerprint) do update
     set count = e.count + 1, last_seen_at = now(), message = excluded.message, digest = excluded.digest;
  return previous is null or previous < now() - interval '1 day';
end $$;

-- 'raise' = tell the administrators, 'clear' = tell them it is over, null = nothing new.
create function public.claim_ops_alert(p_key text, p_active boolean, p_repeat_hours integer default 12)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  a public.ops_alerts%rowtype;
begin
  -- two checks may run at the same moment: only one of them may send
  perform pg_advisory_xact_lock(hashtext('ops_alert:' || p_key));
  select * into a from public.ops_alerts where key = p_key;
  if p_active then
    if a.key is null then
      insert into public.ops_alerts (key) values (p_key);
      return 'raise';
    end if;
    if not a.active then
      update public.ops_alerts set active = true, since = now(), last_sent_at = now() where key = p_key;
      return 'raise';
    end if;
    if a.last_sent_at < now() - make_interval(hours => p_repeat_hours) then
      update public.ops_alerts set last_sent_at = now() where key = p_key;
      return 'raise';
    end if;
    return null;
  end if;
  if a.active then
    update public.ops_alerts set active = false where key = p_key;
    return 'clear';
  end if;
  return null;
end $$;

-- ---- expired bans ----

-- The same result as an unban by an administrator: the account works again, but admission stays
-- revoked and is a separate decision (OD-48).
create function public.lift_expired_bans() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  u record;
  n integer := 0;
begin
  for u in
    select id, banned_until from public.users
     where account_status = 'banned' and banned_until <= now()
     order by banned_until limit 100 for update skip locked
  loop
    update public.users
       set account_status = 'active', banned_until = null, restriction_reason = null,
           restricted_at = null, updated_at = now()
     where id = u.id;
    perform public.write_audit(null, 'user.unbanned',
      jsonb_build_object('user_id', u.id, 'reason', 'ban_expired', 'until', u.banned_until));
    n := n + 1;
  end loop;
  update public.deletion_tombstones
     set banned = false, ban_until = null, purge_after = greatest(purge_after, now() + interval '30 days')
   where banned and ban_until <= now();
  return n;
end $$;
create index users_ban_expiry_idx on public.users (banned_until) where account_status = 'banned';

-- ---- retention ----

-- The logs stay append-only. The only changes besides exported_at are the ones the retention rules
-- ask for, and the age of the row decides, not the caller.
create or replace function public.forbid_log_mutation() returns trigger
language plpgsql set search_path = '' as $$
declare
  before jsonb := to_jsonb(old) - 'exported_at';
begin
  if tg_op = 'DELETE' then
    if old.at < now() - (case tg_table_name when 'security_events' then interval '180 days' else interval '1 year' end) then
      return old;
    end if;
    raise exception 'append-only table' using errcode = '42501';
  end if;
  if tg_table_name = 'security_events' and old.at < now() - interval '30 days'
     and (to_jsonb(new) -> 'ip') = 'null'::jsonb then
    before := before || '{"ip": null}'::jsonb;
  end if;
  if (to_jsonb(new) - 'exported_at') is distinct from before then
    raise exception 'append-only table: only exported_at may change' using errcode = '42501';
  end if;
  return new;
end $$;

create function public.purge_expired_data() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  n bigint;
  done jsonb := '{}'::jsonb;
begin
  update public.security_events set ip = null where ip is not null and at < now() - interval '30 days';
  get diagnostics n = row_count; done := done || jsonb_build_object('event_ips', n);
  delete from public.security_events where at < now() - interval '180 days';
  get diagnostics n = row_count; done := done || jsonb_build_object('security_events', n);
  delete from public.audit_log where at < now() - interval '1 year';
  get diagnostics n = row_count; done := done || jsonb_build_object('audit_log', n);

  -- sessions of a deleted account are personal data with no purpose left
  delete from public.user_sessions s
   where s.expires_at < now() - interval '7 days'
      or exists (select 1 from public.users u where u.id = s.user_id and u.account_status = 'deleted');
  get diagnostics n = row_count; done := done || jsonb_build_object('sessions', n);
  update public.user_sessions set ip = null where ip is not null and created_at < now() - interval '30 days';
  get diagnostics n = row_count; done := done || jsonb_build_object('session_ips', n);
  delete from public.login_states where expires_at < now() - interval '7 days';
  get diagnostics n = row_count; done := done || jsonb_build_object('login_states', n);
  delete from public.test_login_tokens where used_at < now() - interval '30 days';
  delete from public.rate_limit_counters where window_start < now() - interval '1 day';
  get diagnostics n = row_count; done := done || jsonb_build_object('rate_limits', n);
  delete from public.bridge_nonces where seen_at < now() - interval '5 minutes';

  delete from public.server_events where received_at < now() - interval '90 days';
  get diagnostics n = row_count; done := done || jsonb_build_object('server_events', n);
  delete from public.game_stat_batches where occurred_at < now() - interval '90 days';
  update public.server_actions set retry_of = null
   where retry_of in (select id from public.server_actions where finished_at < now() - interval '1 year');
  delete from public.server_action_attempts
   where action_id in (select id from public.server_actions where finished_at < now() - interval '1 year');
  delete from public.server_actions where finished_at < now() - interval '1 year';
  get diagnostics n = row_count; done := done || jsonb_build_object('server_actions', n);

  delete from public.notification_deliveries
   where coalesce(delivered_at, stopped_at) < now() - interval '90 days';
  get diagnostics n = row_count; done := done || jsonb_build_object('deliveries', n);
  delete from public.community_notifications where due_at < now() - interval '180 days';
  get diagnostics n = row_count; done := done || jsonb_build_object('notifications', n);
  delete from public.sms_reply_tokens where expires_at < now() - interval '1 day';

  -- a post deleted by its author: hidden at once, gone after 30 days together with what hangs on it
  with gone as (
    delete from public.posts where deleted_at < now() - interval '30 days' returning id
  ), comments as (
    delete from public.community_comments where target_type = 'post' and target_id in (select id from gone)
  ), attachments as (
    delete from public.media_attachments where target_type = 'post' and target_id in (select id from gone)
  ), bookmarks as (
    delete from public.community_bookmarks where target_type = 'post' and target_id in (select id from gone)
  ), reads as (
    delete from public.community_thread_reads where target_type = 'post' and target_id in (select id from gone)
  )
  select count(*) into n from gone;
  done := done || jsonb_build_object('posts', n);
  delete from public.map_markers where deleted_at < now() - interval '30 days';
  get diagnostics n = row_count; done := done || jsonb_build_object('markers', n);

  delete from public.deletion_tombstones
   where purge_after < now() and not (banned and (ban_until is null or ban_until > now()));
  get diagnostics n = row_count; done := done || jsonb_build_object('tombstones', n);
  delete from public.app_errors where last_seen_at < now() - interval '30 days';
  delete from public.ops_alerts where not active and last_sent_at < now() - interval '30 days';
  return done;
end $$;

-- The clean-up ran on every single request; now it is part of the daily job.
create or replace function public.hit_rate_limit(p_key text, p_window_seconds integer, p_limit integer)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  c integer;
begin
  insert into public.rate_limit_counters as r (key, window_start, count)
  values (p_key, w, 1)
  on conflict (key, window_start) do update set count = r.count + 1
  returning r.count into c;
  return c <= p_limit;
end $$;

-- ---- the two database jobs ----

-- A failing step is recorded instead of thrown, so that the failure itself is visible to the site.
create function public.maintenance_minute() returns void
language plpgsql security definer set search_path = '' as $$
declare
  failure text;
  lifted integer := 0;
begin
  begin
    lifted := public.lift_expired_bans();
  exception when others then
    failure := sqlerrm;
  end;
  perform public.record_job_run('db_minute', failure, jsonb_build_object('bans_lifted', lifted));
end $$;

create function public.maintenance_daily() returns void
language plpgsql security definer set search_path = '' as $$
declare
  failure text;
  done jsonb;
begin
  begin
    done := public.purge_expired_data();
  exception when others then
    failure := sqlerrm;
  end;
  perform public.record_job_run('db_daily', failure, done);
end $$;

-- Asks the site to do what only the site can do (Telegram, alerts). The address and the secret live
-- in Supabase Vault under the names site_url and cron_secret; without them nothing is called.
create function public.call_site_job(p_path text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  base text;
  secret text;
begin
  if to_regclass('vault.decrypted_secrets') is null or to_regnamespace('net') is null then return; end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into base using 'site_url';
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into secret using 'cron_secret';
  if base is null or secret is null then return; end if;
  execute 'select net.http_get(url := $1, headers := $2, timeout_milliseconds := 55000)'
    using rtrim(base, '/') || p_path, jsonb_build_object('Authorization', 'Bearer ' || secret);
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'record_job_run(text, text, jsonb)', 'record_app_error(text, text, text, text)',
    'claim_ops_alert(text, boolean, integer)', 'lift_expired_bans()', 'purge_expired_data()',
    'maintenance_minute()', 'maintenance_daily()', 'call_site_job(text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- Supabase Cron. A plain PostgreSQL (tests, CI) has no pg_cron, and the schedule is skipped there.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    execute 'create extension if not exists pg_net';
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron';
    execute $c$select cron.schedule('mineort-db-minute', '* * * * *', 'select public.maintenance_minute()')$c$;
    execute $c$select cron.schedule('mineort-db-daily', '20 2 * * *', 'select public.maintenance_daily()')$c$;
    execute $c$select cron.schedule('mineort-site-minute', '* * * * *',
      'select public.call_site_job(''/api/cron/community'')')$c$;
    -- pg_cron keeps a row per run for ever
    execute $c$select cron.schedule('mineort-cron-log', '40 2 * * *',
      'delete from cron.job_run_details where end_time < now() - interval ''7 days''')$c$;
  end if;
end $$;
