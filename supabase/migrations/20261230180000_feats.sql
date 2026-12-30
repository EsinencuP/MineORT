-- Heavy achievements ("feats"): a goal in the counters of the game server gives a themed look,
-- a tag, a colour of the nickname and one thing to wear. The catalogue with the goals lives in the
-- site (src/lib/community/achievements.ts) and comes as a parameter; their codes start with "feat_".

alter table public.privacy_settings
  add column nick_color text check (nick_color ~ '^feat_[a-z]{2,20}$'),
  add column worn text[] not null default '{}' check (cardinality(worn) <= 12);

-- Gives what the players of a batch have reached: p_feats = [{code, metric, goal}].
create function public.check_feats(p_players uuid[], p_feats jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  given integer := 0;
begin
  for r in
    select p.user_id, f.code
      from (select distinct unnest(p_players) as uuid) u
      cross join lateral public.community_player(u.uuid) p
      cross join lateral public.game_totals(p.user_id) t
      join jsonb_to_recordset(p_feats) as f(code text, metric text, goal bigint)
        on f.metric = t.metric and t.value >= f.goal
     where not exists (select 1 from public.game_achievements a where a.user_id = p.user_id and a.code = f.code)
     order by p.user_id, f.code
  loop
    perform public.game_award(r.user_id, r.code);
    given := given + 1;
  end loop;
  return given;
end $$;

-- What the players who are in the game wear; only what they have really earned.
create function public.player_looks(p_players uuid[])
returns table (out_player uuid, title text, nick_color text, worn text[])
language sql stable security definer set search_path = '' as $$
  select u.uuid,
         (select a.code from public.game_achievements a where a.user_id = p.user_id and a.code = ps.title),
         (select a.code from public.game_achievements a where a.user_id = p.user_id and a.code = ps.nick_color),
         array(select a.code from public.game_achievements a
                where a.user_id = p.user_id and a.code = any(ps.worn) order by a.code)
    from (select distinct unnest(p_players) as uuid) u
    cross join lateral public.community_player(u.uuid) p
    join public.privacy_settings ps on ps.user_id = p.user_id
   where ps.title is not null or ps.nick_color is not null or cardinality(ps.worn) > 0;
$$;

-- How rare a feat is and who was the first.
create function public.feat_holders()
returns table (code text, holders integer, first_nick text)
language sql stable set search_path = '' as $$
  select a.code, count(*)::integer, (array_agg(m.nickname order by a.earned_at, m.nickname))[1]
    from public.game_achievements a
    join public.community_members(0) m on m.user_id = a.user_id
   where a.code like 'feat\_%'
   group by a.code;
$$;

-- The best of the players who let this viewer see their statistics.
create function public.game_records(p_rank integer, p_top integer)
returns table (metric text, place integer, user_id uuid, nickname text, value bigint)
language sql stable set search_path = '' as $$
  with totals as (
    select d.metric, m.user_id, m.nickname, sum(d.value)::bigint as value
      from public.community_members(p_rank) m
      join public.game_stat_daily d on d.user_id = m.user_id
     where m.show_stats
     group by d.metric, m.user_id, m.nickname
  ), ranks as (
    select t.*, row_number() over (partition by t.metric order by t.value desc, t.nickname)::integer as place from totals t
  )
  select r.metric, r.place, r.user_id, r.nickname, r.value from ranks r where r.place <= p_top order by r.metric, r.place;
$$;

-- A tag is put on to be seen, so it does not depend on who may read "about me".
create or replace function public.community_members(p_rank integer)
returns table (user_id uuid, nickname text, since timestamptz, guild_slug text, guild_name text, guild_tag text,
  guild_color text, rank_name text, rank_level integer, bio text, title text,
  show_stats boolean, show_events boolean, show_discoveries boolean, last_seen_at timestamptz)
language sql stable set search_path = '' as $$
  select u.id, mi.nickname::text,
         case when public.seen_by(coalesce(ps.joined_level, 'all'), p_rank) then mi.created_at end,
         g.slug, g.name, g.tag, g.color, gr.name, case when g.id is not null then gm.rank_level end,
         case when public.seen_by(coalesce(ps.about_level, 'all'), p_rank) then coalesce(ps.bio, '') else '' end,
         ps.title,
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

-- The chronicle also remembers who reached what.
create or replace function public.world_chronicle(p_rank integer, p_articles jsonb, p_kinds text[], p_before timestamptz, p_limit integer)
returns table (kind text, at timestamptz, target text, title text, who text)
language sql stable set search_path = '' as $$
  with members as materialized (select * from public.community_members(p_rank)),
  finds as (
    select distinct on (a.code) a.code, d.discovered_at, d.user_id
      from jsonb_to_recordset(p_articles) as a(code text, kind text, covers jsonb)
      join public.game_discoveries d on d.kind = a.kind and a.covers ? d.code
     order by a.code, d.discovered_at, d.user_id
  ), lines as (
    select 'discovery' as kind, f.discovered_at as at, f.code as target, null::text as title,
           (select m.nickname from members m where m.user_id = f.user_id and m.show_discoveries) as who
      from finds f
    union all
    select 'build', b.created_at, b.id::text, b.title, (select m.nickname from members m where m.user_id = b.author_id)
      from public.builds b where b.deleted_at is null and b.moderation_status = 'approved'
    union all
    select 'project', p.completed_at, p.id::text, p.title, (select m.nickname from members m where m.user_id = p.author_id)
      from public.projects p where p.status = 'done' and p.completed_at is not null
    union all
    select 'event', e.starts_at, e.id::text, e.title, (select m.nickname from members m where m.user_id = e.organizer_id)
      from public.events e
     where e.cancelled_at is null and e.starts_at + make_interval(mins => e.duration_minutes) <= now()
       and (e.visibility = 'public' or (e.visibility = 'signed_in' and p_rank > 0))
    union all
    select 'guild', g.created_at, g.slug, g.name, null from public.guilds g where g.status = 'active'
    union all
    select 'player', m.since, m.nickname, m.nickname, null from members m where m.since is not null
    union all
    select 'feat', a.earned_at, m.nickname, a.code, m.nickname
      from public.game_achievements a join members m on m.user_id = a.user_id
     where a.code like 'feat\_%'
  )
  select * from lines l
   where l.kind = any(p_kinds) and l.at < coalesce(p_before, now())
   order by l.at desc, l.target limit least(p_limit, 100);
$$;

do $$
declare f text;
begin
  foreach f in array array['check_feats(uuid[], jsonb)', 'player_looks(uuid[])', 'feat_holders()',
    'game_records(integer, integer)', 'community_members(integer)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
