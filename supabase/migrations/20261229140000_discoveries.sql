-- Biomes and structures the players have been to, and the articles of the encyclopedia they belong to.
--
-- Where a player found something is not stored: only what and when. A place gets into an article when
-- its author connects a marker of the map with it.

create table public.game_discoveries (
  user_id       uuid not null references public.users (id),
  kind          text not null check (kind in ('biome', 'structure')),
  code          text not null check (code ~ '^[a-z0-9_]{1,60}$'),
  discovered_at timestamptz not null,
  primary key (user_id, kind, code)
);
create index game_discoveries_code_idx on public.game_discoveries (kind, code, discovered_at);
alter table public.game_discoveries enable row level security;
revoke all on public.game_discoveries from public, anon, authenticated;
grant select, insert, update, delete on public.game_discoveries to service_role;

alter table public.map_markers add column wiki_code text check (wiki_code ~ '^[a-z0-9_]{1,60}$');
create index map_markers_wiki_idx on public.map_markers (wiki_code) where wiki_code is not null and deleted_at is null;

-- [{kind, code, at}]. The game may name the same place again, and an older day wins: the first message
-- of a player also carries what the game remembers from before.
create function public.record_player_finds(p_user uuid, p_finds jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.game_discoveries as d (user_id, kind, code, discovered_at)
  select p_user, f.kind, f.code, min(f.at)
    from jsonb_to_recordset(p_finds) as f(kind text, code text, at timestamptz)
   group by f.kind, f.code order by f.kind, f.code
  on conflict (user_id, kind, code) do update set discovered_at = excluded.discovered_at
   where excluded.discovered_at < d.discovered_at;
  if (select count(*) from public.game_discoveries where user_id = p_user and kind = 'biome') >= 10 then
    perform public.game_award(p_user, 'explorer');
  end if;
end $$;

-- What the server knows about articles: [{code, kind, covers: [codes of the game]}]. The name of the
-- first finder depends on their privacy level (p_rank, see community_members); the viewer always
-- sees their own.
create function public.wiki_facts(p_user uuid, p_rank integer, p_articles jsonb)
returns table (article text, visitors bigint, first_at timestamptz, finder text, mine_at timestamptz)
language sql stable set search_path = '' as $$
  with found as (
    select a.code as article, d.user_id, min(d.discovered_at) as at
      from jsonb_to_recordset(p_articles) as a(code text, kind text, covers jsonb)
      join public.game_discoveries d on d.kind = a.kind and a.covers ? d.code
     group by a.code, d.user_id
  ), first as (
    select distinct on (f.article) f.article, f.user_id, f.at from found f order by f.article, f.at, f.user_id
  )
  select f.article, count(*), min(f.at),
         (select m.nickname from first x join public.community_members(case when x.user_id = p_user then 2 else p_rank end) m
             on m.user_id = x.user_id and m.show_discoveries where x.article = f.article),
         min(f.at) filter (where f.user_id = p_user)
    from found f group by f.article;
$$;

create or replace function public.bridge_record_events(p_server uuid, p_events jsonb, p_markers boolean)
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

    if e.type in ('player.stats', 'player.death', 'player.discoveries') and uid is null then
      out_result := 'unknown_player';
    elsif e.type = 'player.stats' then
      out_result := case when public.record_player_stats(p_server, uid, e.player, e.at,
        coalesce(e.data -> 'values', '{}'), coalesce(e.data -> 'regions', '[]')) then 'accepted' else 'duplicate' end;
    elsif e.type = 'player.discoveries' then
      perform public.record_player_finds(uid, coalesce(e.data -> 'finds', '[]'));
      out_result := 'accepted';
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

revoke execute on function public.record_player_finds(uuid, jsonb), public.wiki_facts(uuid, integer, jsonb) from public, anon, authenticated;
grant execute on function public.record_player_finds(uuid, jsonb), public.wiki_facts(uuid, integer, jsonb) to service_role;
