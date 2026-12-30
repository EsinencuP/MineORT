-- Heavy achievements: who gets them, what is worn, how rare they are, records and the chronicle.
begin;
do $$
declare
  ann uuid := gen_random_uuid(); bob uuid := gen_random_uuid(); srv uuid;
  ann_game uuid := gen_random_uuid(); bob_game uuid := gen_random_uuid(); stranger uuid := gen_random_uuid();
  feats jsonb := '[{"code":"feat_dragon","metric":"dragon_kills","goal":10},{"code":"feat_fisher","metric":"fish_caught","goal":5000}]';
  t timestamptz := now() - interval '3 hours'; look record; got text;
begin
  insert into public.users(id, display_name, site_role) values (ann,'Ann','player'),(bob,'Bob','player');
  insert into public.bridge_servers(name) values ('Feats') returning id into srv;
  insert into public.minecraft_identities(user_id, nickname, mc_uuid, binding_status, game_identity, has_game_history)
  values (ann,'Feat_Ann',ann_game,'confirmed','confirmed',true),(bob,'Feat_Bob',bob_game,'confirmed','confirmed',true);
  insert into public.access_memberships(user_id, status, decided_at) values (ann,'approved',now()),(bob,'approved',now());

  perform public.record_player_stats(srv, ann, ann_game, t, '{"dragon_kills":9,"fish_caught":12}', '[]');
  if public.check_feats(array[ann_game, stranger], feats) <> 0 then raise exception 'feats: given too early'; end if;
  perform public.record_player_stats(srv, ann, ann_game, t + interval '5 minutes', '{"dragon_kills":10,"fish_caught":40}', '[]');
  if public.check_feats(array[ann_game, ann_game, stranger], feats) <> 1 then raise exception 'feats: not given'; end if;
  if public.check_feats(array[ann_game], feats) <> 0 then raise exception 'feats: given twice'; end if;
  if (select count(*) from public.community_notifications where user_id = ann and kind = 'achievement') <> 1 then raise exception 'feats: no message'; end if;

  -- only what is earned is shown in the game
  if exists (select 1 from public.player_looks(array[ann_game])) then raise exception 'look: nothing was put on'; end if;
  insert into public.privacy_settings(user_id, title, nick_color, worn, about_level)
  values (ann, 'feat_dragon', 'feat_fisher', array['feat_dragon','feat_fisher'], 'me');
  select * into look from public.player_looks(array[ann_game, bob_game, stranger]);
  if look.out_player <> ann_game or look.title <> 'feat_dragon' or look.nick_color is not null or look.worn <> array['feat_dragon'] then
    raise exception 'look: %', look; end if;
  begin
    update public.privacy_settings set nick_color = 'red' where user_id = ann;
    raise exception 'look: any colour is accepted';
  exception when check_violation then null; end;

  -- a tag is put on to be seen, whatever "about me" says
  if (select m.title from public.community_members(0) m where m.user_id = ann) <> 'feat_dragon' then raise exception 'members: tag'; end if;

  if (select h.holders || h.first_nick from public.feat_holders() h where h.code = 'feat_dragon') <> '1Feat_Ann' then raise exception 'holders'; end if;

  -- records keep to the privacy of the statistics
  if exists (select 1 from public.game_records(0, 3) r where r.nickname = 'Feat_Ann') then raise exception 'records: closed statistics'; end if;
  update public.privacy_settings set stats_level = 'all' where user_id = ann;
  insert into public.privacy_settings(user_id, stats_level) values (bob, 'all');
  perform public.record_player_stats(srv, bob, bob_game, t, '{"dragon_kills":1,"fish_caught":100}', '[]');
  select string_agg(r.place || r.nickname, ',' order by r.place) into got from public.game_records(0, 3) r
   where r.metric = 'fish_caught' and r.nickname like 'Feat\_%';
  if got <> '1Feat_Bob,2Feat_Ann' then raise exception 'records: %', got; end if;

  update public.game_achievements set earned_at = now() - interval '1 hour' where user_id = ann;
  if not exists (select 1 from public.world_chronicle(0, '[]', array['feat'], null, 10) c
    where c.who = 'Feat_Ann' and c.title = 'feat_dragon') then raise exception 'chronicle'; end if;
end $$;
rollback;
