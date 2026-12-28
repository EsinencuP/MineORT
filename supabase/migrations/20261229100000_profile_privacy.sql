-- Who sees what in a profile: everybody, members of the server or only the player. And the title.
--
-- The old yes/no columns (show_first_join, show_guild, show_stats) stay until the next release: the
-- site that is running while this migration is applied still writes them. Nothing reads them here.

alter table public.privacy_settings
  add column about_level text not null default 'all' check (about_level in ('all', 'members', 'me')),
  add column joined_level text not null default 'all' check (joined_level in ('all', 'members', 'me')),
  add column guild_level text not null default 'all' check (guild_level in ('all', 'members', 'me')),
  -- what the site has not shown so far stays closed until the player opens it
  add column stats_level text not null default 'me' check (stats_level in ('all', 'members', 'me')),
  add column events_level text not null default 'me' check (events_level in ('all', 'members', 'me')),
  add column discoveries_level text not null default 'me' check (discoveries_level in ('all', 'members', 'me')),
  -- the code of an achievement the player has
  add column title text,
  drop constraint privacy_settings_map_visibility_check,
  add constraint privacy_settings_map_visibility_check check (map_visibility in ('all', 'guild', 'me'));

update public.privacy_settings
   set joined_level = case when show_first_join then 'all' else 'me' end,
       guild_level = case when show_guild then 'all' else 'me' end,
       stats_level = case when show_stats then 'all' else 'me' end;

alter table public.map_trail_points
  drop constraint map_trail_points_visibility_check,
  add constraint map_trail_points_visibility_check check (visibility in ('all', 'guild', 'me'));

-- p_rank: 0 a guest, 1 a member of the server, 2 the player or a moderator
create function public.seen_by(p_level text, p_rank integer) returns boolean
language sql immutable set search_path = '' as $$
  select p_rank >= case p_level when 'all' then 0 when 'members' then 1 else 2 end;
$$;

-- The players of the community as this viewer may see them. What is closed is null, not a hint.
create function public.community_members(p_rank integer)
returns table (user_id uuid, nickname text, since timestamptz, guild_slug text, guild_name text, guild_tag text,
  guild_color text, rank_name text, rank_level integer, bio text, title text,
  show_stats boolean, show_events boolean, show_discoveries boolean, last_seen_at timestamptz)
language sql stable set search_path = '' as $$
  select u.id, mi.nickname::text,
         case when public.seen_by(coalesce(ps.joined_level, 'all'), p_rank) then mi.created_at end,
         g.slug, g.name, g.tag, g.color, gr.name, case when g.id is not null then gm.rank_level end,
         case when public.seen_by(coalesce(ps.about_level, 'all'), p_rank) then coalesce(ps.bio, '') else '' end,
         case when public.seen_by(coalesce(ps.about_level, 'all'), p_rank) then ps.title end,
         public.seen_by(coalesce(ps.stats_level, 'me'), p_rank),
         public.seen_by(coalesce(ps.events_level, 'me'), p_rank),
         public.seen_by(coalesce(ps.discoveries_level, 'me'), p_rank),
         case when public.seen_by(coalesce(ps.stats_level, 'me'), p_rank) then mi.last_seen_at end
    from public.minecraft_identities mi
    join public.users u on u.id = mi.user_id and u.account_status = 'active'
    join public.access_memberships am on am.user_id = u.id and am.status = 'approved'
    left join public.privacy_settings ps on ps.user_id = u.id
    left join public.guild_members gm on gm.user_id = u.id and gm.status = 'active'
     and public.seen_by(coalesce(ps.guild_level, 'all'), p_rank)
    left join public.guilds g on g.id = gm.guild_id and g.status = 'active'
    left join public.guild_ranks gr on gr.id = gm.rank_id and g.id is not null
   where mi.binding_status in ('reserved', 'confirmed');
$$;

-- What a guest sees. The running site reads these two views, so they keep their columns.
create or replace view public.public_profiles as
  select nickname, since, bio, show_stats from public.community_members(0);
create or replace view public.public_members as
  select nickname, since, guild_slug, guild_name, guild_tag, guild_color, rank_name, rank_level
    from public.community_members(0);

-- "Only me" on the live map: the old rule let the guild see everybody who did not choose "all".
create or replace function public.map_read_trails(p_user uuid, p_staff boolean, p_dim text)
returns jsonb language sql stable set search_path = '' as $$
  with visible as (
    select p.*
    from public.map_trail_points p
    join public.users u on u.id = p.user_id and u.account_status = 'active'
    left join public.privacy_settings ps on ps.user_id = p.user_id
    left join public.guild_members gm on gm.user_id = p.user_id and gm.status = 'active'
    left join public.guilds g on g.id = gm.guild_id and g.status = 'active'
    left join public.guild_members peer on peer.guild_id = g.id
      and peer.user_id = p_user and peer.status = 'active'
    where p.dim = p_dim and p.recorded_at >= now() - interval '32 minutes'
      and (
        (p.user_id = p_user and p.recorded_at >= now() - interval '30 minutes')
        or (p.user_id <> p_user and p.recorded_at <= now() - interval '2 minutes' and (
          p_staff
          or (
            exists (select 1 from public.access_memberships a
              where a.user_id = p.user_id and a.status = 'approved')
            and (p.visibility = 'all' or (p.visibility = 'guild' and peer.user_id is not null and p.guild_id = g.id))
            and (coalesce(ps.map_visibility, 'all') = 'all'
              or (ps.map_visibility = 'guild' and peer.user_id is not null))
          )
        ))
      )
  ), tracks as (
    select user_id = p_user as mine, max(recorded_at) as last_at,
           jsonb_agg(jsonb_build_array(x, z) order by recorded_at) as points
    from visible
    group by server_id, user_id, segment_at
  )
  select jsonb_build_object(
    'nickname', (select nickname from public.minecraft_identities
      where user_id = p_user and binding_status = 'confirmed' and game_identity = 'confirmed'),
    'latest', (select extract(epoch from max(recorded_at)) * 1000 from visible where user_id = p_user),
    'tracks', coalesce((select jsonb_agg(
      jsonb_build_object('mine', mine, 'points', points) order by last_at) from tracks), '[]'::jsonb)
  );
$$;

revoke execute on function public.seen_by(text, integer), public.community_members(integer) from public, anon, authenticated;
grant execute on function public.seen_by(text, integer), public.community_members(integer) to service_role;
