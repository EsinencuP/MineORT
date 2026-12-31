-- The path behind a player on the map is short: the site rubs it out from its far end, so every
-- point comes with its time in milliseconds, and nothing older than five minutes is sent.
-- Who sees whose path does not change, and others still see it two minutes later.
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
    where p.dim = p_dim and p.recorded_at >= now() - interval '5 minutes'
      and (
        p.user_id = p_user
        or (p.recorded_at <= now() - interval '2 minutes' and (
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
           jsonb_agg(jsonb_build_array(x, z, floor(extract(epoch from recorded_at) * 1000))
             order by recorded_at) as points
    from visible
    group by server_id, user_id, segment_at
  )
  select jsonb_build_object(
    'nickname', (select nickname from public.minecraft_identities
      where user_id = p_user and binding_status = 'confirmed' and game_identity = 'confirmed'),
    'now', floor(extract(epoch from now()) * 1000),
    'tracks', coalesce((select jsonb_agg(
      jsonb_build_object('mine', mine, 'points', points) order by last_at) from tracks), '[]'::jsonb)
  );
$$;
