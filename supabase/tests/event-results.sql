-- Events after publishing: changes, seats and the waiting list, results, winners and pictures.
begin;
do $$
declare
  ann uuid := gen_random_uuid(); bob uuid := gen_random_uuid(); cat uuid := gen_random_uuid(); dan uuid := gen_random_uuid();
  eid uuid; other uuid; cover uuid; pic uuid; pid uuid; code text; day timestamptz := now() + interval '3 days';
begin
  insert into public.users(id, display_name) values (ann, 'Ann'), (bob, 'Bob'), (cat, 'Cat'), (dan, 'Dan');
  insert into public.access_memberships(user_id, status, decided_at)
    select id, 'approved', now() from public.users where id in (ann, bob, cat, dan);
  insert into public.media(uploader_id, storage_key, bytes, width, height) values (ann, 'a/1', 10, 10, 10) returning id into cover;
  insert into public.media(uploader_id, storage_key, bytes, width, height) values (ann, 'a/2', 10, 10, 10) returning id into pic;
  insert into public.projects(author_id, title) values (bob, 'Bridge') returning id into pid;

  -- a draft of its author becomes public later
  eid := public.event_save(ann, null, 'Contest', 'Lighthouses', 'No fights', day, 60, 'UTC', 'Spawn', 'contest', 2,
    'private', null, null, null, cover, 900);
  if exists (select 1 from public.read_events(bob, false, null, null, eid)) then raise exception 'a draft is visible'; end if;
  if (select rules from public.events where id = eid) <> 'No fights'
     or not exists (select 1 from public.media_attachments where media_id = cover and target_id = eid) then raise exception 'created'; end if;
  begin perform public.event_save(bob, eid, 'Mine now', '', '', day, 60, 'UTC', '', 'other', null, 'public', null, null, null, null, 900); code := 'ok';
  exception when raise_exception then code := sqlerrm; end;
  if code <> 'event_not_found' then raise exception 'another player changed the event: %', code; end if;
  begin perform public.event_save(ann, eid, 'Contest', '', '', day, 60, 'UTC', '', 'other', null, 'public', null, null, pid, cover, 900); code := 'ok';
  exception when raise_exception then code := sqlerrm; end;
  if code <> 'event_project_forbidden' then raise exception 'a project of another player: %', code; end if;
  perform public.event_save(ann, eid, 'Contest', 'Lighthouses', 'No fights', day, 90, 'UTC', 'Spawn', 'contest', 2,
    'public', null, null, null, cover, 900);
  if (select duration_minutes from public.events where id = eid) <> 90 then raise exception 'changed'; end if;

  -- more seats go to the waiting list; fewer than already taken is refused
  perform public.event_signup(bob, eid, 'join', false, 900);
  perform public.event_signup(cat, eid, 'waitlist', false, 900);
  begin perform public.event_save(ann, eid, 'Contest', '', '', day, 90, 'UTC', '', 'contest', 1, 'public', null, null, null, cover, 900); code := 'ok';
  exception when raise_exception then code := sqlerrm; end;
  if code <> 'event_seats_taken' then raise exception 'fewer seats than people: %', code; end if;
  perform public.event_save(ann, eid, 'Contest', '', '', day, 90, 'UTC', '', 'contest', 3, 'public', null, null, null, cover, 900);
  if (select offered_until from public.event_waitlist where event_id = eid and user_id = cat) is null then raise exception 'the seat was not offered'; end if;
  perform public.event_signup(cat, eid, 'confirm', false, 900);

  -- results
  begin perform public.event_results_save(ann, eid, 'Early', '[]', '{}'); code := 'ok'; exception when raise_exception then code := sqlerrm; end;
  if code <> 'event_not_over' then raise exception 'results before the end: %', code; end if;
  update public.events set starts_at = now() - interval '1 day' where id = eid;
  begin perform public.event_save(ann, eid, 'Late', '', '', day, 90, 'UTC', '', 'contest', 3, 'public', null, null, null, cover, 900); code := 'ok';
  exception when raise_exception then code := sqlerrm; end;
  if code <> 'event_past' then raise exception 'a finished event changed: %', code; end if;
  begin perform public.event_results_save(ann, eid, '', jsonb_build_array(jsonb_build_object('user', dan, 'place', 1)), '{}'); code := 'ok';
  exception when raise_exception then code := sqlerrm; end;
  if code <> 'event_winner_invalid' then raise exception 'a winner who was not there: %', code; end if;
  perform public.event_results_save(ann, eid, ' Thanks ', jsonb_build_array(
    jsonb_build_object('user', bob, 'place', 1, 'note', '9 votes'), jsonb_build_object('user', ann, 'place', 2)), array[pic]);
  if (select results from public.events where id = eid) <> 'Thanks'
     or (select count(*) from public.media_attachments where target_type = 'event' and target_id = eid) <> 2
     or (select array_agg(user_id) from public.game_achievements where game_achievements.code = 'winner') <> array[bob]
     or (select count(*) from public.community_notifications where kind = 'event_results') <> 2 then raise exception 'results'; end if;
  perform public.event_results_save(ann, eid, 'Corrected', jsonb_build_array(jsonb_build_object('user', cat, 'place', 1)), '{}');
  if (select count(*) from public.event_results where event_id = eid) <> 1
     or (select count(*) from public.community_notifications where kind = 'event_results') <> 2 then raise exception 'correction'; end if;

  -- two people are not a contest
  other := public.event_save(bob, null, 'Duel', '', '', day, 60, 'UTC', '', 'contest', null, 'public', null, null, pid, null, 900);
  perform public.event_signup(dan, other, 'join', false, 900);
  update public.events set starts_at = now() - interval '1 day' where id = other;
  perform public.event_results_save(bob, other, '', jsonb_build_array(jsonb_build_object('user', dan, 'place', 1)), '{}');
  if exists (select 1 from public.game_achievements where user_id = dan and game_achievements.code = 'winner') then raise exception 'an award for a duel'; end if;
end $$;
rollback;
