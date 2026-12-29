-- Announcements, sign-up by approval, news for the staff, the guest book, the chronicle and the week.
begin;
do $$
declare
  ann uuid := gen_random_uuid(); bob uuid := gen_random_uuid(); cat uuid := gen_random_uuid(); mod uuid := gen_random_uuid(); out uuid := gen_random_uuid();
  eid uuid; draft uuid; pid uuid; app uuid; rep uuid; mark uuid; code text; n integer; day timestamptz := now() + interval '3 days'; r record;
  monday timestamptz := (date_trunc('week', now() at time zone 'Europe/Chisinau') + interval '7 days 10 hours 5 minutes') at time zone 'Europe/Chisinau';
begin
  insert into public.users(id, display_name, site_role) values (ann, 'Ann', 'player'), (bob, 'Bob', 'player'), (cat, 'Cat', 'player'),
    (mod, 'Mod', 'moderator'), (out, 'Out', 'player');
  insert into public.access_memberships(user_id, status, decided_at) select id, 'approved', now() from public.users where id in (ann, bob, cat, mod);
  insert into public.minecraft_identities(user_id, nickname, mc_uuid, binding_status, game_identity, has_game_history)
    values (ann, 'Ann_1', gen_random_uuid(), 'confirmed', 'confirmed', true), (bob, 'Bob_1', gen_random_uuid(), 'confirmed', 'confirmed', true);
  insert into public.telegram_bot_links(user_id, chat_id, status) values (bob, 1, 'connected'), (cat, 2, 'connected'), (mod, 3, 'connected');
  insert into public.notification_preferences(user_id, channels) values (bob, '{"event_announced":{"telegram":true}}'), (cat, '{"events":{"telegram":true},"event_announced":{"telegram":false}}');

  -- a new event: an entry for every member who may see it, Telegram only for those who asked
  eid := public.event_save(ann, null, 'Walk', '', '', day, 60, 'UTC', '', 'meetup', 2, 'public', null, null, null, null, 900, true, true);
  if (select array_agg(user_id order by user_id) from public.community_notifications where kind = 'event_announced' and target_id = eid)
     <> (select array_agg(u order by u) from unnest(array[bob, cat, mod]) u) then raise exception 'who was told'; end if;
  if (select array_agg(c.user_id) from public.notification_deliveries d join public.community_notifications c on c.id = d.notification_id
       where c.kind = 'event_announced') <> array[bob] then raise exception 'telegram without a wish'; end if;
  if (select count(*) from public.claim_group_posts(5)) <> 1 or (select count(*) from public.claim_group_posts(5)) <> 0 then raise exception 'group post'; end if;
  draft := public.event_save(ann, null, 'Secret', '', '', day, 60, 'UTC', '', 'meetup', null, 'private', null, null, null, null, 900);
  if exists (select 1 from public.community_notifications where target_id = draft and kind = 'event_announced') then raise exception 'a draft was announced'; end if;
  perform public.event_save(ann, draft, 'Secret', '', '', day, 60, 'UTC', '', 'meetup', null, 'signed_in', null, null, null, null, 900);
  if (select count(*) from public.community_notifications where target_id = draft and kind = 'event_announced') <> 3 then raise exception 'an opened draft'; end if;
  if exists (select 1 from public.telegram_group_posts where target_id = draft) then raise exception 'members only event in the group'; end if;

  -- approval
  perform public.event_signup(bob, eid, 'join', false, 900);
  perform public.event_signup(bob, eid, 'join', false, 900);
  perform public.event_signup(cat, eid, 'waitlist', false, 900);
  select * into r from public.event_signup_summary(array[eid], bob);
  if r.joined or not r.requested or r.requests <> 0 or r.attendees <> 1 then raise exception 'request: %', r; end if;
  if (select requests from public.event_signup_summary(array[eid], ann)) <> 2 then raise exception 'requests of the organiser'; end if;
  if (select count(*) from public.community_notifications where kind = 'event_request' and user_id = ann) <> 2 then raise exception 'the organiser was not told once'; end if;
  begin perform public.event_request_answer(cat, eid, bob, true); code := 'ok'; exception when raise_exception then code := sqlerrm; end;
  if code <> 'event_not_found' then raise exception 'a stranger let somebody in: %', code; end if;
  perform public.event_request_answer(ann, eid, bob, true);
  if not exists (select 1 from public.event_attendees where event_id = eid and user_id = bob) then raise exception 'not let in'; end if;
  begin perform public.event_request_answer(ann, eid, cat, true); code := 'ok'; exception when raise_exception then code := sqlerrm; end;
  if code <> 'event_full' or not exists (select 1 from public.event_requests where user_id = cat) then raise exception 'a full event: %', code; end if;
  perform public.event_request_answer(ann, eid, cat, false);
  if (select count(*) from public.community_notifications where kind = 'event_declined' and user_id = cat) <> 1 then raise exception 'the refusal is silent'; end if;
  begin perform public.event_request_answer(ann, eid, cat, true); code := 'ok'; exception when raise_exception then code := sqlerrm; end;
  if code <> 'event_request_gone' then raise exception 'answered twice: %', code; end if;
  perform public.event_signup(bob, eid, 'leave', false, 900);
  insert into public.event_invitations(event_id, user_id) values (eid, cat);
  perform public.event_signup(cat, eid, 'join', false, 900);
  if not exists (select 1 from public.event_attendees where event_id = eid and user_id = cat) then raise exception 'an invited player waits'; end if;

  -- official news: only the staff, only news
  insert into public.posts(author_id, kind, body, visibility) values (mod, 'news', 'Restart', 'public') returning id into pid;
  begin perform public.announce_news(ann, pid); code := 'ok'; exception when raise_exception then code := sqlerrm; end;
  if code <> 'forbidden' then raise exception 'a player announced: %', code; end if;
  perform public.announce_news(mod, pid);
  perform public.announce_news(mod, pid);
  if (select count(*) from public.community_notifications where kind = 'announcement') <> 3 then raise exception 'announcement'; end if;

  -- an application and a complaint: the staff hear of it until somebody decides
  insert into public.applications(user_id, status, text) values (out, 'pending', 'Hi') returning id into app;
  if (select array_agg(user_id) from public.community_notifications where kind = 'staff_application') <> array[mod] then raise exception 'staff application'; end if;
  if not exists (select 1 from public.notification_deliveries d join public.community_notifications c on c.id = d.notification_id
                  where c.kind = 'staff_application' and d.channel = 'telegram') then raise exception 'staff telegram'; end if;
  perform public.decide_application(mod, app, 'reject', 'Too short');
  if (select removed_at from public.community_notifications where kind = 'staff_application') is null
     or (select user_id from public.community_notifications where kind = 'application_decided') <> out then raise exception 'decision'; end if;
  insert into public.moderation_reports(reporter_id, target_type, target_id, reason) values (ann, 'post', pid, 'Spam here') returning id into rep;
  insert into public.moderation_reports(reporter_id, target_type, target_id, reason) values (bob, 'post', pid, 'Spam again');
  if (select count(*) from public.community_notifications where kind = 'staff_report') <> 1 then raise exception 'two messages about one thing'; end if;
  update public.moderation_reports set status = 'dismissed' where id = rep;
  if exists (select 1 from public.community_notifications where kind = 'staff_report' and removed_at is null) then raise exception 'a closed complaint'; end if;

  -- the guest book
  insert into public.map_markers(author_id, dim, x, z, name, icon, visibility) values (ann, 'overworld', 1, 1, 'Mill', 'house', 'public') returning id into mark;
  perform public.community_add_comment(bob, 'marker', mark, 'I was here', null, '{}', false);
  update public.map_markers set visibility = 'private' where id = mark;
  begin perform public.community_add_comment(bob, 'marker', mark, 'Again', null, '{}', false); code := 'ok'; exception when raise_exception then code := sqlerrm; end;
  if code <> 'thread_not_found' then raise exception 'a closed place: %', code; end if;
  delete from public.map_markers where id = mark;
  if exists (select 1 from public.community_comments where target_type = 'marker') then raise exception 'comments without a place'; end if;

  -- the chronicle
  insert into public.builds(author_id, title) values (bob, 'Tower');
  insert into public.builds(author_id, title, moderation_status) values (bob, 'Hidden', 'hidden');
  perform public.record_player_finds(ann, jsonb_build_array(jsonb_build_object('kind', 'biome', 'code', 'ocean', 'at', now() - interval '1 hour')));
  update public.events set starts_at = now() - interval '1 day' where id in (eid, draft);
  select count(*) into n from public.world_chronicle(0, '[{"code":"ocean","kind":"biome","covers":["ocean"]}]', '{discovery,build,event}', now() + interval '1 minute', 50);
  if n <> 3 then raise exception 'chronicle of a guest: %', n; end if;
  if (select count(*) from public.world_chronicle(1, '[]', '{event}', null, 50)) <> 2 then raise exception 'chronicle of a player'; end if;
  if (select who from public.world_chronicle(1, '[{"code":"ocean","kind":"biome","covers":["ocean"]}]', '{discovery}', null, 5)) is not null then raise exception 'a closed name'; end if;
  if exists (select 1 from public.world_chronicle(1, '[]', '{build}', now() - interval '1 day', 5)) then raise exception 'paging'; end if;

  -- the week closes once, on Monday after ten
  if public.close_week(monday - interval '1 hour') then raise exception 'too early'; end if;
  if public.close_week(monday + interval '1 day') then raise exception 'on Tuesday'; end if;
  if not public.close_week(monday) or public.close_week(monday + interval '5 minutes') then raise exception 'the week was not closed once'; end if;
  if (select (numbers ->> 'builds')::integer from public.weekly_summaries) <> 1
     or (select count(*) from public.community_notifications where kind = 'weekly_summary') <> 4 then raise exception 'numbers of the week'; end if;
  perform * from public.delivery_report();
end $$;
rollback;
