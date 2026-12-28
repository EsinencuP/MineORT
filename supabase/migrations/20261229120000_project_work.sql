-- Projects: stages, news, the route on the map and what the participants have actually brought.
--
-- A participant says how much they brought, the organiser confirms it. Only a confirmed amount moves
-- the progress of a need, in the same transaction, so two confirmations at once cannot lose one.

alter table public.projects
  add column route_marker_id uuid references public.map_markers (id) on delete set null,
  add column route_done smallint not null default 0 check (route_done between 0 and 100);
create index projects_route_idx on public.projects (route_marker_id) where route_marker_id is not null;
comment on column public.projects.route_done is 'Share of the route that already works, from its start, in percent.';

create table public.project_stages (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  title      text not null check (length(btrim(title)) between 1 and 80),
  note       text not null default '' check (length(note) <= 200),
  status     text not null default 'todo' check (status in ('todo', 'now', 'done')),
  marker_id  uuid references public.map_markers (id) on delete set null,
  position   integer not null default 0,
  created_at timestamptz not null default now()
);
create index project_stages_project_idx on public.project_stages (project_id, position);
create index project_stages_marker_idx on public.project_stages (marker_id) where marker_id is not null;

create table public.project_updates (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  author_id  uuid not null references public.users (id),
  body       text not null check (length(btrim(body)) between 3 and 1000),
  created_at timestamptz not null default now()
);
create index project_updates_project_idx on public.project_updates (project_id, created_at desc);

create table public.project_contributions (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  need_id    uuid not null references public.project_needs (id) on delete cascade,
  user_id    uuid not null references public.users (id),
  quantity   integer check (quantity is null or quantity between 1 and 100000),
  note       text not null default '' check (length(note) <= 200),
  accepted   boolean,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check ((accepted is null) = (decided_at is null))
);
create index project_contributions_project_idx on public.project_contributions (project_id, created_at desc);
create unique index project_contributions_open_idx on public.project_contributions (need_id, user_id) where accepted is null;
comment on column public.project_contributions.accepted is 'Null until the organiser decides.';

alter table public.project_stages enable row level security;
alter table public.project_updates enable row level security;
alter table public.project_contributions enable row level security;
revoke all on public.project_stages, public.project_updates, public.project_contributions from public, anon, authenticated;
grant select, insert, update, delete on public.project_stages, public.project_updates, public.project_contributions to service_role;

-- The project of its author, locked, or an error. Strangers get no hint that it exists.
create function public.project_owned(p_actor uuid, p_project uuid)
returns public.projects language plpgsql set search_path = '' as $$
declare p public.projects;
begin
  perform public.assert_member_or_staff(p_actor);
  select * into p from public.projects where id = p_project and author_id = p_actor for update;
  if not found then raise exception 'project_not_found'; end if;
  if p.status = 'cancelled' then raise exception 'project_closed'; end if;
  return p;
end $$;

create function public.project_stage_save(p_actor uuid, p_project uuid, p_stage uuid, p_title text, p_note text,
  p_status text, p_marker uuid)
returns uuid language plpgsql set search_path = '' as $$
declare
  s public.project_stages;
  sid uuid := p_stage;
begin
  perform public.project_owned(p_actor, p_project);
  if p_stage is not null then
    select * into s from public.project_stages where id = p_stage and project_id = p_project;
    if not found then raise exception 'project_stage_not_found'; end if;
  end if;
  if p_marker is not null and p_marker is distinct from s.marker_id and not public.marker_usable(p_actor, p_marker)
    then raise exception 'project_marker_invalid'; end if;
  if p_stage is null then
    if (select count(*) from public.project_stages where project_id = p_project) >= 20
      then raise exception 'project_stages_limit'; end if;
    insert into public.project_stages(project_id, title, note, status, marker_id, position)
      values (p_project, btrim(p_title), btrim(p_note), p_status, p_marker,
        (select coalesce(max(position), 0) + 1 from public.project_stages where project_id = p_project))
      returning id into sid;
  else
    update public.project_stages set title = btrim(p_title), note = btrim(p_note), status = p_status, marker_id = p_marker
      where id = p_stage;
  end if;
  update public.projects set updated_at = now() where id = p_project;
  return sid;
end $$;

create function public.project_route_set(p_actor uuid, p_project uuid, p_marker uuid, p_done integer)
returns void language plpgsql set search_path = '' as $$
declare p public.projects;
begin
  p := public.project_owned(p_actor, p_project);
  if p_marker is not null and p_marker is distinct from p.route_marker_id and not (
    public.marker_usable(p_actor, p_marker)
    and exists (select 1 from public.map_markers m where m.id = p_marker and m.kind in ('path', 'route')))
    then raise exception 'project_marker_invalid'; end if;
  update public.projects set route_marker_id = p_marker, route_done = case when p_marker is null then 0 else p_done end,
    updated_at = now() where id = p_project;
end $$;

-- News of the project; those who take part hear about it.
create function public.project_update_add(p_actor uuid, p_project uuid, p_body text)
returns uuid language plpgsql set search_path = '' as $$
declare
  uid uuid;
  helper uuid;
begin
  perform public.project_owned(p_actor, p_project);
  if not public.hit_rate_limit('project-news:' || p_project::text, 86400, 5) then raise exception 'project_news_limited'; end if;
  insert into public.project_updates(project_id, author_id, body) values (p_project, p_actor, btrim(p_body)) returning id into uid;
  update public.projects set updated_at = now() where id = p_project;
  for helper in select user_id from public.project_supporters where project_id = p_project and user_id <> p_actor loop
    perform public.queue_community_notification(helper, 'guilds', 'project_news', 'project', p_project, 'project-news:' || uid::text);
  end loop;
  return uid;
end $$;

-- Moves the need by a confirmed amount. The caller has locked the project.
create function public.project_need_add(p_need uuid, p_quantity integer)
returns void language sql set search_path = '' as $$
  update public.project_needs set quantity_done = quantity_done + p_quantity,
    done = done or (quantity_needed is not null and quantity_done + p_quantity >= quantity_needed)
   where id = p_need and p_quantity is not null
$$;

-- "I brought this much". Whoever brings something takes part, so the first time also joins the project.
-- The organiser needs nobody to confirm their own share.
create function public.project_contribute(p_user uuid, p_project uuid, p_need uuid, p_quantity integer, p_note text)
returns void language plpgsql set search_path = '' as $$
declare
  p public.projects;
  n public.project_needs;
  own boolean;
begin
  perform public.assert_member_or_staff(p_user);
  select * into p from public.projects where id = p_project and status <> 'cancelled' for update;
  if not found then raise exception 'project_not_found'; end if;
  if p.status = 'done' then raise exception 'project_closed'; end if;
  select * into n from public.project_needs where id = p_need and project_id = p_project;
  if not found then raise exception 'project_need_not_found'; end if;
  if (n.quantity_needed is null) <> (p_quantity is null) then raise exception 'project_contribution_invalid'; end if;
  if not public.hit_rate_limit('contribution:' || p_user::text, 3600, 30) then raise exception 'post_rate_limited'; end if;
  own := p.author_id = p_user;
  if own then
    insert into public.project_contributions(project_id, need_id, user_id, quantity, note, accepted, decided_at)
      values (p_project, p_need, p_user, p_quantity, btrim(p_note), true, now());
    perform public.project_need_add(p_need, p_quantity);
    perform public.game_award(p_user, 'raid_contribution');
    return;
  end if;
  if not exists (select 1 from public.project_supporters where project_id = p_project and user_id = p_user) then
    if (select count(*) from public.project_supporters where project_id = p_project) >= p.max_supporters
      then raise exception 'project_full'; end if;
    insert into public.project_supporters(project_id, user_id) values (p_project, p_user);
  end if;
  insert into public.project_contributions(project_id, need_id, user_id, quantity, note)
    values (p_project, p_need, p_user, p_quantity, btrim(p_note))
    on conflict (need_id, user_id) where accepted is null
    do update set quantity = excluded.quantity, note = excluded.note, created_at = now();
  perform public.queue_community_notification(p.author_id, 'guilds', 'project_contribution', 'project', p_project,
    concat('contribution:', p_project, ':', p_user, ':', current_date));
end $$;

-- The organiser confirms, with another number if the count was different, or declines.
create function public.project_contribution_decide(p_actor uuid, p_contribution uuid, p_accept boolean, p_quantity integer)
returns void language plpgsql set search_path = '' as $$
declare
  c public.project_contributions;
  amount integer;
begin
  select * into c from public.project_contributions where id = p_contribution;
  if not found then raise exception 'project_contribution_not_found'; end if;
  perform public.project_owned(p_actor, c.project_id);
  -- read again under the lock of the project: someone else may have decided meanwhile
  select * into c from public.project_contributions where id = p_contribution and accepted is null;
  if not found then raise exception 'project_contribution_not_found'; end if;
  amount := case when c.quantity is null then null else coalesce(p_quantity, c.quantity) end;
  update public.project_contributions set accepted = p_accept, decided_at = now(),
    quantity = case when p_accept then amount else quantity end where id = c.id;
  if p_accept then
    perform public.project_need_add(c.need_id, amount);
    perform public.game_award(c.user_id, 'raid_contribution');
    perform public.queue_community_notification(c.user_id, 'guilds', 'raid_contribution', 'project', c.project_id,
      'contribution-confirmed:' || c.id::text);
  end if;
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'project_owned(uuid, uuid)', 'project_stage_save(uuid, uuid, uuid, text, text, text, uuid)',
    'project_route_set(uuid, uuid, uuid, integer)', 'project_update_add(uuid, uuid, text)',
    'project_need_add(uuid, integer)', 'project_contribute(uuid, uuid, uuid, integer, text)',
    'project_contribution_decide(uuid, uuid, boolean, integer)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
