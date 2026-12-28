-- What happens in the game: visits, play time, the vanilla statistics and the place of the last death.
-- The game server sends whole counters, not differences. A lost, late or repeated message therefore
-- cannot spoil the numbers: the next one carries everything again.

alter table public.minecraft_identities add column last_seen_at timestamptz;
alter table public.map_markers add column expires_at timestamptz;
create index map_markers_expiry_idx on public.map_markers (expires_at) where expires_at is not null and deleted_at is null;

-- the last counters of every player; the differences go to game_stat_daily
create table public.game_stat_counters (
  server_id  uuid not null references public.bridge_servers (id) on delete cascade,
  mc_uuid    uuid not null,
  counted_at timestamptz not null,
  counters   jsonb not null,
  primary key (server_id, mc_uuid)
);
alter table public.game_stat_counters enable row level security;
revoke all on public.game_stat_counters from anon, authenticated;

-- The first counters of a player belong to the time before the site was counting. They go to this
-- day: the totals include them, the seasons do not.
create function public.stat_day(p_first boolean, p_at timestamptz) returns date
language sql immutable set search_path = '' as $$
  select case when p_first then date '2000-01-01' else (p_at at time zone 'UTC')::date end;
$$;

create function public.record_player_stats(p_server uuid, p_user uuid, p_uuid uuid, p_at timestamptz, p_values jsonb, p_regions jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  prev public.game_stat_counters%rowtype;
  known boolean;
  explored integer;
begin
  select * into prev from public.game_stat_counters where server_id = p_server and mc_uuid = p_uuid for update;
  known := found;
  if known and prev.counted_at >= p_at then return false; end if;

  -- a smaller number means another world or a restored backup: counting goes on from there
  insert into public.game_stat_daily as d (user_id, day, metric, value)
  select p_user, public.stat_day(not known, p_at), v.key, v.value::bigint - coalesce((prev.counters ->> v.key)::bigint, 0)
    from jsonb_each_text(p_values) v
   where v.value::bigint > coalesce((prev.counters ->> v.key)::bigint, 0)
   order by v.key
  on conflict (user_id, day, metric) do update set value = d.value + excluded.value;

  insert into public.game_stat_counters (server_id, mc_uuid, counted_at, counters)
  values (p_server, p_uuid, p_at, p_values)
  on conflict (server_id, mc_uuid) do update
    set counted_at = excluded.counted_at, counters = public.game_stat_counters.counters || excluded.counters;

  insert into public.game_discovered_regions (user_id, dim, rx, rz, discovered_at)
  select distinct on (r.dim, r.rx, r.rz) p_user, r.dim, r.rx, r.rz, p_at
    from jsonb_to_recordset(p_regions) as r(dim text, rx integer, rz integer)
   order by r.dim, r.rx, r.rz
  on conflict do nothing;
  get diagnostics explored = row_count;
  if explored > 0 then
    insert into public.game_stat_daily as d (user_id, day, metric, value)
    values (p_user, public.stat_day(false, p_at), 'discovered_regions', explored)
    on conflict (user_id, day, metric) do update set value = d.value + excluded.value;
    perform public.game_check_cartographer(p_user);
  end if;
  return true;
end $$;

-- One private marker for a day; the next death moves it.
create function public.mark_death(p_user uuid, p_at timestamptz, p_dim text, p_x integer, p_y integer, p_z integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_at < now() - interval '1 day' then return; end if;
  update public.map_markers set deleted_at = now()
   where author_id = p_user and expires_at is not null and deleted_at is null;
  insert into public.map_markers (author_id, kind, dim, x, y, z, name, icon, visibility, moderation_status, expires_at)
  values (p_user, 'point', p_dim, p_x, least(greatest(p_y, -64), 320), p_z, 'Место смерти', 'pin', 'private', 'approved', p_at + interval '1 day');
end $$;

-- Events of a server in the order they happened: [{event_id, type, player_uuid, occurred_at, ...}].
--   accepted | duplicate | unknown_player (nothing is stored: the nickname is not confirmed)
create function public.bridge_record_events(p_server uuid, p_events jsonb, p_markers boolean)
returns table (out_event uuid, out_result text)
language plpgsql security definer set search_path = '' as $$
declare
  e record;
  uid uuid;
begin
  for e in
    select (j ->> 'event_id')::uuid as id, j ->> 'type' as type, (j ->> 'player_uuid')::uuid as player,
           (j ->> 'occurred_at')::timestamptz as at, j - array['event_id', 'type', 'occurred_at'] as data
      from jsonb_array_elements(p_events) with ordinality as t(j, n) order by t.n
  loop
    out_event := e.id;
    uid := null;
    if e.player is not null then
      select user_id into uid from public.community_player(e.player);
    end if;

    if e.type in ('player.stats', 'player.death') and uid is null then
      out_result := 'unknown_player';
    elsif e.type = 'player.stats' then
      out_result := case when public.record_player_stats(p_server, uid, e.player, e.at,
        coalesce(e.data -> 'values', '{}'), coalesce(e.data -> 'regions', '[]')) then 'accepted' else 'duplicate' end;
    else
      insert into public.server_events (server_id, event_id, type, payload, occurred_at)
      values (p_server, e.id, e.type, e.data, e.at) on conflict do nothing;
      out_result := case when found then 'accepted' else 'duplicate' end;
      if out_result = 'accepted' and e.type = 'player.death' and p_markers and e.data ? 'dim' then
        perform public.mark_death(uid, e.at, e.data ->> 'dim',
          (e.data ->> 'x')::integer, (e.data ->> 'y')::integer, (e.data ->> 'z')::integer);
      end if;
    end if;
    if uid is not null then
      update public.minecraft_identities set last_seen_at = e.at
       where user_id = uid and mc_uuid = e.player and binding_status = 'confirmed'
         and (last_seen_at is null or last_seen_at < e.at);
    end if;
    return next;
  end loop;
end $$;

-- ---- messages for players who are in the game: one request for the whole server ----

create function public.claim_server_deliveries(p_players uuid[])
returns table (out_player uuid, out_user uuid, out_lease uuid, out_item jsonb)
language sql security definer set search_path = '' as $$
  with online as (
    select u.uuid, p.user_id from unnest(p_players) u(uuid) cross join lateral public.community_player(u.uuid) p
  ), due as (
    select d.notification_id, o.uuid, o.user_id from public.notification_deliveries d
    join public.community_notifications n on n.id = d.notification_id
    join online o on o.user_id = n.user_id
    where d.channel = 'minecraft' and d.next_attempt_at <= now() and n.due_at > now() - interval '7 days'
      and d.delivered_at is null and d.stopped_at is null and n.removed_at is null
    order by d.next_attempt_at, d.notification_id limit 50 for update of d skip locked
  ), leased as (
    update public.notification_deliveries d set lease_id = gen_random_uuid(),
      attempts = d.attempts + 1, next_attempt_at = now() + interval '30 seconds'
    from due where d.notification_id = due.notification_id and d.channel = 'minecraft'
    returning d.notification_id, d.lease_id, due.uuid, due.user_id
  )
  select l.uuid, l.user_id, l.lease_id, to_jsonb(n)
    from public.community_notifications n join leased l on l.notification_id = n.id
   order by n.due_at;
$$;

create function public.finish_server_deliveries(p_leases uuid[], p_delivered boolean) returns void
language sql security definer set search_path = '' as $$
  update public.notification_deliveries
     set delivered_at = case when p_delivered then now() end,
         stopped_at = case when p_delivered then null else now() end, lease_id = null
   where lease_id = any (p_leases) and channel = 'minecraft' and delivered_at is null and stopped_at is null;
$$;

-- No game server has ever used these: the differences they expected are replaced by whole counters,
-- and a request per player by a request per server.
drop function public.game_record_stats(uuid, uuid, uuid, timestamptz, jsonb, jsonb);
drop function public.claim_game_deliveries(uuid);
drop function public.finish_game_delivery(uuid, uuid, uuid, boolean);

-- ---- personal data and time limits ----

-- The statistics belong to the player: they go together with the account.
create function public.forget_game_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.game_stat_counters c using public.minecraft_identities mi
   where mi.user_id = new.id and c.mc_uuid = mi.mc_uuid;
  delete from public.game_stat_daily where user_id = new.id;
  delete from public.game_discovered_regions where user_id = new.id;
  update public.minecraft_identities set last_seen_at = null where user_id = new.id;
  update public.map_markers set deleted_at = now() where author_id = new.id and expires_at is not null and deleted_at is null;
  return new;
end $$;
create trigger users_forget_game_activity after update of account_status on public.users
  for each row when (new.account_status = 'deleted' and old.account_status <> 'deleted')
  execute function public.forget_game_activity();

create or replace function public.maintenance_minute() returns void
language plpgsql security definer set search_path = '' as $$
declare
  failure text;
  lifted integer := 0;
  expired integer := 0;
begin
  begin
    lifted := public.lift_expired_bans();
    update public.map_markers set deleted_at = now() where expires_at <= now() and deleted_at is null;
    get diagnostics expired = row_count;
  exception when others then
    failure := sqlerrm;
  end;
  perform public.record_job_run('db_minute', failure, jsonb_build_object('bans_lifted', lifted, 'markers_expired', expired));
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'stat_day(boolean, timestamptz)', 'record_player_stats(uuid, uuid, uuid, timestamptz, jsonb, jsonb)',
    'mark_death(uuid, timestamptz, text, integer, integer, integer)', 'bridge_record_events(uuid, jsonb, boolean)',
    'claim_server_deliveries(uuid[])', 'finish_server_deliveries(uuid[], boolean)', 'forget_game_activity()'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
