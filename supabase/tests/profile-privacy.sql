-- Three levels of a profile, the title and "only me" on the live map.
begin;
do $$
declare
  ann uuid := gen_random_uuid(); bob uuid := gen_random_uuid(); cat uuid := gen_random_uuid();
  boss uuid := gen_random_uuid();
  gid uuid; srv uuid; r record; tracks jsonb;
begin
  insert into public.users(id, display_name, site_role) values (ann, 'Ann', 'player'), (bob, 'Bob', 'player'), (cat, 'Cat', 'player'), (boss, 'Boss', 'admin');
  insert into public.minecraft_identities(user_id, nickname, mc_uuid, binding_status, game_identity)
  values (ann, 'Ann_1', gen_random_uuid(), 'confirmed', 'confirmed'), (bob, 'Bob_1', gen_random_uuid(), 'confirmed', 'confirmed'),
         (cat, 'Cat_1', gen_random_uuid(), 'confirmed', 'confirmed');
  insert into public.access_memberships(user_id, status, decided_at) values (ann, 'approved', now()), (bob, 'approved', now());
  select public.create_guild(boss, 'Stone', 'stone', 'STN', '#112233', '', ann) into gid;

  -- without settings: the profile is open, the numbers are not
  select * into r from public.community_members(0) where user_id = ann;
  if r.since is null or r.guild_slug <> 'stone' or r.rank_level is null or r.show_stats or r.show_events or r.show_discoveries then
    raise exception 'defaults: %', r; end if;
  if exists (select 1 from public.community_members(2) where user_id = cat) then raise exception 'a stranger is in the list'; end if;

  insert into public.privacy_settings(user_id, bio, title, about_level, joined_level, guild_level, stats_level, events_level)
  values (ann, 'I dig', 'marker', 'members', 'me', 'members', 'members', 'all');
  select * into r from public.community_members(0) where user_id = ann;
  if r.bio <> '' or r.title is not null or r.since is not null or r.guild_slug is not null or r.rank_level is not null
     or r.show_stats or not r.show_events then raise exception 'guest: %', r; end if;
  if exists (select 1 from public.public_members where nickname = 'Ann_1' and guild_slug is not null)
     or (select bio from public.public_profiles where nickname = 'Ann_1') <> '' then raise exception 'the views show more than a guest may see'; end if;
  select * into r from public.community_members(1) where user_id = ann;
  if r.bio <> 'I dig' or r.title <> 'marker' or r.guild_slug <> 'stone' or not r.show_stats or r.since is not null then raise exception 'member: %', r; end if;
  select * into r from public.community_members(2) where user_id = ann;
  if r.since is null then raise exception 'the player does not see their own date'; end if;

  -- the live map: nobody but the player and the staff
  insert into public.bridge_servers(name) values ('T') returning id into srv;
  update public.privacy_settings set map_visibility = 'me' where user_id = ann;
  if (select out_visibility from public.map_resolve_players(array(select mc_uuid from public.minecraft_identities where user_id = ann))) <> 'me' then
    raise exception 'map: level'; end if;
  insert into public.guild_members(guild_id, user_id, rank_id, rank_level, status)
  select gid, bob, id, level, 'active' from public.guild_ranks where guild_id = gid order by level desc limit 1;
  insert into public.map_trail_points(server_id, user_id, recorded_at, segment_at, dim, x, y, z, visibility, guild_id)
  values (srv, ann, now() - interval '5 minutes', now() - interval '5 minutes', 'overworld', 1, 64, 1, 'me', gid),
         (srv, ann, now() - interval '4 minutes', now() - interval '5 minutes', 'overworld', 9, 64, 9, 'all', gid);
  tracks := public.map_read_trails(bob, false, 'overworld') -> 'tracks';
  if jsonb_array_length(tracks) <> 0 then raise exception 'map: the guild sees a hidden player: %', tracks; end if;
  if jsonb_array_length(public.map_read_trails(ann, false, 'overworld') -> 'tracks') <> 1
     or jsonb_array_length(public.map_read_trails(bob, true, 'overworld') -> 'tracks') <> 1 then raise exception 'map: own trail or staff'; end if;
  update public.privacy_settings set map_visibility = 'guild' where user_id = ann;
  if jsonb_array_length(public.map_read_trails(bob, false, 'overworld') -> 'tracks') <> 1 then raise exception 'map: guild'; end if;
end $$;
rollback;
