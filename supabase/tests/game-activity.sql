-- Visits, statistics, the marker of the last death and messages for players in the game.
begin;
create function pg_temp.send(p_srv uuid, p_type text, p_uuid uuid, p_at timestamptz, p_data jsonb default '{}', p_id uuid default gen_random_uuid())
returns text language sql as $$
  select out_result from public.bridge_record_events(p_srv, jsonb_build_array(
    jsonb_build_object('event_id', p_id, 'type', p_type, 'player_uuid', p_uuid, 'occurred_at', p_at) || p_data), true) $$;
create function pg_temp.total(p_user uuid, p_metric text) returns bigint language sql as $$
  select coalesce((select value from public.game_totals(p_user) where metric = p_metric), 0) $$;
do $$
declare
  ann uuid := gen_random_uuid(); bob uuid := gen_random_uuid(); srv uuid; season uuid;
  game uuid := gen_random_uuid(); stranger uuid := gen_random_uuid(); visit uuid := gen_random_uuid();
  t timestamptz := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC' - interval '12 hours'; got text; n bigint; lease uuid;
begin
  insert into public.users(id, display_name, site_role) values (ann,'Ann','player'),(bob,'Bob','player');
  insert into public.bridge_servers(name) values ('Activity') returning id into srv;
  insert into public.minecraft_identities(user_id, nickname, mc_uuid, binding_status, game_identity, has_game_history)
  values (ann, 'Ann_1', game, 'confirmed', 'confirmed', true);
  insert into public.minecraft_identities(user_id, nickname) values (bob, 'Bob_1');
  insert into public.access_memberships(user_id, status, decided_at) values (ann, 'approved', now()), (bob, 'approved', now());

  -- visits: stored once, the last one is remembered
  if pg_temp.send(srv, 'player.join', game, t, '{}', visit) <> 'accepted' then raise exception 'visit: refused'; end if;
  if pg_temp.send(srv, 'player.join', game, t, '{}', visit) <> 'duplicate' then raise exception 'visit: stored twice'; end if;
  perform pg_temp.send(srv, 'player.quit', game, t - interval '1 hour');
  if (select last_seen_at from public.minecraft_identities where user_id = ann) <> t then raise exception 'visit: last seen'; end if;
  if pg_temp.send(srv, 'player.join', stranger, t) <> 'accepted' then raise exception 'visit: stranger'; end if;

  -- statistics: whole counters; what was there before the site counts in the total, not in a season
  if pg_temp.send(srv, 'player.stats', stranger, t, '{"values":{"play_seconds":5}}') <> 'unknown_player' then raise exception 'stats: stranger'; end if;
  perform pg_temp.send(srv, 'player.stats', game, t, '{"values":{"play_seconds":1000,"deaths":0}}');
  perform pg_temp.send(srv, 'player.stats', game, t + interval '5 minutes', '{"values":{"play_seconds":1300,"deaths":1}}');
  if pg_temp.send(srv, 'player.stats', game, t + interval '5 minutes', '{"values":{"play_seconds":1300,"deaths":1}}') <> 'duplicate'
     or pg_temp.send(srv, 'player.stats', game, t + interval '1 minute', '{"values":{"play_seconds":1100}}') <> 'duplicate' then raise exception 'stats: repeat'; end if;
  if pg_temp.total(ann, 'play_seconds') <> 1300 or pg_temp.total(ann, 'deaths') <> 1 then raise exception 'stats: total %', pg_temp.total(ann, 'play_seconds'); end if;
  insert into public.game_seasons(name, starts_on, ends_on, metrics)
  values ('S', (now() - interval '3 days')::date, (now() + interval '3 days')::date, array['play_seconds']) returning id into season;
  if (select value from public.game_season_ranks(season)) <> 300 then raise exception 'stats: season'; end if;
  -- the counters start again after a new world, and nothing is lost or counted twice
  perform pg_temp.send(srv, 'player.stats', game, t + interval '10 minutes', '{"values":{"play_seconds":10}}');
  perform pg_temp.send(srv, 'player.stats', game, t + interval '15 minutes', '{"values":{"play_seconds":110}}');
  if pg_temp.total(ann, 'play_seconds') <> 1400 or pg_temp.total(ann, 'deaths') <> 1 then raise exception 'stats: new world'; end if;
  -- a region counts once
  perform pg_temp.send(srv, 'player.stats', game, t + interval '20 minutes', '{"values":{"play_seconds":110},"regions":[{"dim":"overworld","rx":0,"rz":1},{"dim":"overworld","rx":0,"rz":1}]}');
  perform pg_temp.send(srv, 'player.stats', game, t + interval '25 minutes', '{"values":{"play_seconds":110},"regions":[{"dim":"overworld","rx":0,"rz":1}]}');
  if pg_temp.total(ann, 'discovered_regions') <> 1 then raise exception 'stats: regions'; end if;

  -- death: one private marker for a day
  if pg_temp.send(srv, 'player.death', game, now() - interval '2 days', '{"dim":"overworld","x":1,"y":64,"z":1}') <> 'accepted'
     or exists (select 1 from public.map_markers where author_id = ann) then raise exception 'death: too old'; end if;
  perform pg_temp.send(srv, 'player.death', game, now() - interval '1 hour', '{"dim":"overworld","x":10,"y":-90,"z":20}', visit);
  if exists (select 1 from public.map_markers where author_id = ann) then raise exception 'death: repeated event'; end if;
  perform pg_temp.send(srv, 'player.death', game, now() - interval '1 hour', '{"dim":"overworld","x":10,"y":-90,"z":20}');
  perform pg_temp.send(srv, 'player.death', game, now(), '{"dim":"nether","x":30,"y":70,"z":40}');
  perform pg_temp.send(srv, 'player.death', game, now()); -- a world without a map
  select string_agg(dim || x || visibility, ',') into got from public.map_markers where author_id = ann and deleted_at is null;
  if got <> 'nether30private' then raise exception 'death: %', got; end if;
  update public.map_markers set expires_at = now() where author_id = ann and deleted_at is null;
  perform public.maintenance_minute();
  if exists (select 1 from public.map_markers where author_id = ann and deleted_at is null) then raise exception 'death: marker stayed'; end if;

  -- messages: only for confirmed players of the list, a lease protects from a second copy
  perform public.queue_community_notification(ann, 'game', 'sms', 'sms', gen_random_uuid(), 'a');
  perform public.queue_community_notification(bob, 'game', 'sms', 'sms', gen_random_uuid(), 'b');
  select count(*), min(out_lease::text)::uuid into n, lease from public.claim_server_deliveries(array[game, stranger]);
  if n <> 1 then raise exception 'messages: % instead of 1', n; end if;
  if exists (select 1 from public.claim_server_deliveries(array[game])) then raise exception 'messages: handed out twice'; end if;
  perform public.finish_server_deliveries(array[lease], true);
  if (select count(*) from public.notification_deliveries where channel = 'minecraft' and delivered_at is not null) <> 1 then raise exception 'messages: not finished'; end if;

  -- the account takes its statistics along
  perform public.delete_account(ann, ann, null);
  if exists (select 1 from public.game_stat_daily where user_id = ann) or exists (select 1 from public.game_stat_counters where mc_uuid = game) then
    raise exception 'delete: statistics stayed'; end if;
end $$;
rollback;
