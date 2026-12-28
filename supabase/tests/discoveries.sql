-- Discoveries of the players: repeats, the older day, the award and whose name is shown.
begin;
do $$
declare
  ann uuid := gen_random_uuid(); bob uuid := gen_random_uuid(); srv uuid; ann_game uuid := gen_random_uuid(); bob_game uuid := gen_random_uuid();
  t timestamptz := date_trunc('second', now()) - interval '1 day'; r record;
  articles jsonb := '[{"code":"ocean","kind":"biome","covers":["ocean","deep_ocean"]},{"code":"village","kind":"structure","covers":["village_plains"]}]';
begin
  insert into public.users(id, display_name) values (ann, 'Ann'), (bob, 'Bob');
  insert into public.bridge_servers(name) values ('Finds') returning id into srv;
  insert into public.minecraft_identities(user_id, nickname, mc_uuid, binding_status, game_identity, has_game_history)
    values (ann, 'Ann_1', ann_game, 'confirmed', 'confirmed', true), (bob, 'Bob_1', bob_game, 'confirmed', 'confirmed', true);
  insert into public.access_memberships(user_id, status, decided_at) values (ann, 'approved', now()), (bob, 'approved', now());

  select * into r from public.bridge_record_events(srv, jsonb_build_array(
    jsonb_build_object('event_id', gen_random_uuid(), 'type', 'player.discoveries', 'player_uuid', ann_game, 'occurred_at', t, 'finds', jsonb_build_array(
      jsonb_build_object('kind', 'biome', 'code', 'ocean', 'at', t), jsonb_build_object('kind', 'biome', 'code', 'ocean', 'at', t - interval '1 hour'),
      jsonb_build_object('kind', 'biome', 'code', 'deep_ocean', 'at', t)))), true);
  if r.out_result <> 'accepted' then raise exception 'refused: %', r.out_result; end if;
  if (select out_result from public.bridge_record_events(srv, jsonb_build_array(jsonb_build_object('event_id', gen_random_uuid(),
    'type', 'player.discoveries', 'player_uuid', gen_random_uuid(), 'occurred_at', t, 'finds', '[]'::jsonb)), true)) <> 'unknown_player' then raise exception 'a stranger'; end if;
  perform public.record_player_finds(bob, jsonb_build_array(jsonb_build_object('kind', 'biome', 'code', 'ocean', 'at', t + interval '1 hour')));
  perform public.record_player_finds(bob, jsonb_build_array(jsonb_build_object('kind', 'biome', 'code', 'ocean', 'at', t + interval '5 hours')));

  -- two biomes of one article are one visit; the first finder is hidden until they allow it
  select * into r from public.wiki_facts(bob, 1, articles);
  if r.article <> 'ocean' or r.visitors <> 2 or r.first_at <> t - interval '1 hour' or r.finder is not null
     or r.mine_at <> t + interval '1 hour' then raise exception 'facts: %', r; end if;
  if (select finder from public.wiki_facts(ann, 1, articles)) <> 'Ann_1' then raise exception 'own name'; end if;
  insert into public.privacy_settings(user_id, discoveries_level) values (ann, 'members')
    on conflict (user_id) do update set discoveries_level = 'members';
  if (select finder from public.wiki_facts(bob, 1, articles)) <> 'Ann_1' then raise exception 'name for members'; end if;
  if (select finder from public.wiki_facts(null, 0, articles)) is not null then raise exception 'name for a guest'; end if;

  -- the award: ten biomes, structures do not count
  perform public.record_player_finds(ann, (select jsonb_agg(jsonb_build_object('kind', 'structure', 'code', 's' || n, 'at', t)) from generate_series(1, 9) n));
  if exists (select 1 from public.game_achievements where user_id = ann and code = 'explorer') then raise exception 'early award'; end if;
  perform public.record_player_finds(ann, (select jsonb_agg(jsonb_build_object('kind', 'biome', 'code', 'b' || n, 'at', t)) from generate_series(1, 8) n));
  if not exists (select 1 from public.game_achievements where user_id = ann and code = 'explorer') then raise exception 'no award'; end if;
end $$;
rollback;
