-- Project work: stages and the route with their markers, news, contributions and their confirmation.
begin;
do $$
declare
  ann uuid := gen_random_uuid(); bob uuid := gen_random_uuid(); cat uuid := gen_random_uuid();
  pid uuid; rails uuid; design uuid; point uuid; route uuid; hidden_route uuid; sid uuid; cid uuid; code text;
begin
  insert into public.users(id, display_name) values (ann, 'Ann'), (bob, 'Bob'), (cat, 'Cat');
  insert into public.access_memberships(user_id, status, decided_at)
    values (ann, 'approved', now()), (bob, 'approved', now()), (cat, 'approved', now());
  insert into public.projects(author_id, title, max_supporters) values (ann, 'Railway', 1) returning id into pid;
  insert into public.project_needs(project_id, title, quantity_needed) values (pid, 'Rails', 100) returning id into rails;
  insert into public.project_needs(project_id, title) values (pid, 'Design') returning id into design;
  insert into public.map_markers(author_id, dim, x, z, name, icon) values (ann, 'overworld', 1, 1, 'Port', 'house') returning id into point;
  insert into public.map_markers(author_id, kind, dim, x, z, name, icon, geometry, visibility)
    values (ann, 'route', 'overworld', 1, 1, 'Line', 'house', '[[[0,0],[10,0]]]', 'private') returning id into route;
  insert into public.map_markers(author_id, kind, dim, x, z, name, icon, geometry, visibility)
    values (bob, 'route', 'overworld', 1, 1, 'Secret', 'house', '[[[0,0],[10,0]]]', 'private') returning id into hidden_route;

  -- stages
  begin perform public.project_stage_save(bob, pid, null, 'Mine', '', 'todo', null); code := 'ok';
  exception when raise_exception then code := sqlerrm; end;
  if code <> 'project_not_found' then raise exception 'a stranger added a stage: %', code; end if;
  sid := public.project_stage_save(ann, pid, null, ' Port ', '', 'done', point);
  perform public.project_stage_save(ann, pid, null, 'Spawn', '', 'now', null);
  perform public.project_stage_save(ann, pid, sid, 'Port', 'Ready', 'done', point);
  if (select string_agg(title || ':' || note, ',' order by position) from public.project_stages where project_id = pid) <> 'Port:Ready,Spawn:'
    then raise exception 'stages'; end if;

  -- the route
  begin perform public.project_route_set(ann, pid, point, 50); code := 'ok'; exception when raise_exception then code := sqlerrm; end;
  if code <> 'project_marker_invalid' then raise exception 'a point became a route: %', code; end if;
  begin perform public.project_route_set(ann, pid, hidden_route, 50); code := 'ok'; exception when raise_exception then code := sqlerrm; end;
  if code <> 'project_marker_invalid' then raise exception 'a private route of another player: %', code; end if;
  perform public.project_route_set(ann, pid, route, 40);
  if (select route_done from public.projects where id = pid) <> 40 then raise exception 'route'; end if;

  -- bringing something joins the project; only a confirmed amount counts
  begin perform public.project_contribute(bob, pid, rails, null, ''); code := 'ok'; exception when raise_exception then code := sqlerrm; end;
  if code <> 'project_contribution_invalid' then raise exception 'no amount: %', code; end if;
  perform public.project_contribute(bob, pid, rails, 60, '');
  perform public.project_contribute(bob, pid, rails, 70, 'two chests');
  if (select count(*) from public.project_supporters where project_id = pid) <> 1
     or (select count(*) from public.project_contributions where user_id = bob) <> 1
     or (select quantity_done from public.project_needs where id = rails) <> 0
     or (select count(*) from public.community_notifications where user_id = ann and kind = 'project_contribution') <> 1
    then raise exception 'declared'; end if;
  begin perform public.project_contribute(cat, pid, rails, 5, ''); code := 'ok'; exception when raise_exception then code := sqlerrm; end;
  if code <> 'project_full' then raise exception 'over the limit of helpers: %', code; end if;

  select id into cid from public.project_contributions where user_id = bob;
  begin perform public.project_contribution_decide(bob, cid, true, null); code := 'ok'; exception when raise_exception then code := sqlerrm; end;
  if code <> 'project_not_found' then raise exception 'a helper confirmed their own share: %', code; end if;
  perform public.project_contribution_decide(ann, cid, true, 64);
  if (select quantity_done from public.project_needs where id = rails) <> 64
     or not exists (select 1 from public.game_achievements where user_id = bob and game_achievements.code = 'raid_contribution')
    then raise exception 'confirmed'; end if;
  begin perform public.project_contribution_decide(ann, cid, true, null); code := 'ok'; exception when raise_exception then code := sqlerrm; end;
  if code <> 'project_contribution_not_found' then raise exception 'confirmed twice: %', code; end if;

  -- the organiser's own share counts at once and closes the need
  perform public.project_contribute(ann, pid, rails, 36, '');
  if not (select done and quantity_done = 100 from public.project_needs where id = rails) then raise exception 'own share'; end if;
  perform public.project_contribute(bob, pid, design, null, 'drawing');
  select id into cid from public.project_contributions where need_id = design;
  perform public.project_contribution_decide(ann, cid, false, null);
  if (select done from public.project_needs where id = design) then raise exception 'a declined share counted'; end if;

  -- news reach the helpers
  perform public.project_update_add(ann, pid, 'The bridge is ready');
  if (select count(*) from public.community_notifications where user_id = bob and kind = 'project_news') <> 1
     or exists (select 1 from public.community_notifications where user_id = ann and kind = 'project_news') then raise exception 'news'; end if;

  update public.projects set status = 'cancelled' where id = pid;
  begin perform public.project_update_add(ann, pid, 'Again'); code := 'ok'; exception when raise_exception then code := sqlerrm; end;
  if code <> 'project_closed' then raise exception 'news of a closed project: %', code; end if;
end $$;
rollback;
