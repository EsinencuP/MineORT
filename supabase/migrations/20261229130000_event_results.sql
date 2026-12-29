-- Events: rules, a cover, changes after publishing and the results with winners and pictures.
-- The organiser may let people in one by one (approval) and may show everybody who comes (public_list).
--
-- A draft is an event with the audience "private": its author opens it to others when it is ready.

alter table public.events
  add column rules text not null default '' check (length(rules) <= 1000),
  add column cover_media_id uuid references public.media (id) on delete set null,
  add column results text not null default '' check (length(results) <= 2000),
  add column results_at timestamptz,
  add column approval boolean not null default false,
  add column public_list boolean not null default false;

create table public.event_results (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id  uuid not null references public.users (id),
  place    smallint not null check (place between 1 and 10),
  note     text not null default '' check (length(note) <= 120),
  primary key (event_id, user_id)
);
create index event_results_user_idx on public.event_results (user_id);
alter table public.event_results enable row level security;
revoke all on public.event_results from public, anon, authenticated;
grant select, insert, update, delete on public.event_results to service_role;

-- Creates (p_event is null) or changes an event. The time is not here: moving an event is an action of
-- its own, the participants are told about it. p_cover is the picture to show from now on, or null.
create function public.event_save(p_user uuid, p_event uuid, p_title text, p_description text, p_rules text,
  p_starts_at timestamptz, p_duration integer, p_tz text, p_place text, p_category text, p_seats integer,
  p_visibility text, p_guild uuid, p_marker uuid, p_project uuid, p_cover uuid, p_hold_seconds integer,
  p_approval boolean default false, p_public_list boolean default false)
returns uuid language plpgsql set search_path = '' as $$
declare
  e public.events;
  eid uuid := p_event;
begin
  perform public.assert_member_or_staff(p_user);
  if p_event is null then
    if p_project is null then
      eid := public.create_calendar_event(p_user, p_title, p_description, p_starts_at, p_duration, p_tz, p_place,
        p_category, p_seats, p_visibility, p_guild, p_marker);
    else
      eid := public.create_raid_event(p_user, p_title, p_description, p_starts_at, p_duration, p_tz, p_place,
        p_category, p_seats, p_visibility, p_guild, p_marker, p_project);
    end if;
  else
    select * into e from public.events where id = p_event and organizer_id = p_user for update;
    if not found then raise exception 'event_not_found'; end if;
    if e.cancelled_at is not null then raise exception 'event_cancelled'; end if;
    if e.starts_at + make_interval(mins => e.duration_minutes) <= now() then raise exception 'event_past'; end if;
    if p_seats < (select count(*) from public.event_attendees where event_id = eid)
      then raise exception 'event_seats_taken'; end if;
    if p_project is not null and p_project is distinct from e.project_id and not exists (
      select 1 from public.projects where id = p_project and author_id = p_user and status in ('recruiting', 'in_progress'))
      then raise exception 'event_project_forbidden'; end if;
    update public.events set title = btrim(p_title), description = p_description, duration_minutes = p_duration,
      place = p_place, category = p_category, seats_limit = p_seats, visibility = p_visibility, guild_id = p_guild,
      marker_id = p_marker, project_id = p_project where id = eid;
    perform public.event_promote_waitlist(eid, p_hold_seconds);
  end if;

  if p_cover is not null and p_cover is distinct from e.cover_media_id then
    if not exists (select 1 from public.media where id = p_cover and uploader_id = p_user and deleted_at is null
      and visibility = 'public') then raise exception 'upload_missing'; end if;
    insert into public.media_attachments(media_id, target_type, target_id, position) values (p_cover, 'event', eid, 0);
  end if;
  update public.events set rules = p_rules, cover_media_id = p_cover, approval = p_approval, public_list = p_public_list
   where id = eid;
  return eid;
end $$;

-- What the event ended with: places, a few words and pictures. The organiser may correct it later.
-- The mark in the profile is for a real contest: at least three participants, open to others, and the
-- organiser does not give it to themselves.
create function public.event_results_save(p_user uuid, p_event uuid, p_text text, p_winners jsonb, p_media uuid[])
returns void language plpgsql set search_path = '' as $$
declare
  e public.events;
  w record;
  pictures integer;
  attached integer;
  first_time boolean;
begin
  perform public.assert_member_or_staff(p_user);
  select * into e from public.events where id = p_event and organizer_id = p_user for update;
  if not found then raise exception 'event_not_found'; end if;
  if e.cancelled_at is not null then raise exception 'event_cancelled'; end if;
  if e.starts_at + make_interval(mins => e.duration_minutes) > now() then raise exception 'event_not_over'; end if;
  first_time := e.results_at is null;

  delete from public.event_results where event_id = p_event;
  for w in select (j ->> 'user')::uuid as user_id, (j ->> 'place')::smallint as place, coalesce(j ->> 'note', '') as note
             from jsonb_array_elements(p_winners) j loop
    if not exists (select 1 from public.event_attendees where event_id = p_event and user_id = w.user_id)
      then raise exception 'event_winner_invalid'; end if;
    insert into public.event_results(event_id, user_id, place, note) values (p_event, w.user_id, w.place, btrim(w.note))
      on conflict do nothing;
    if not found then raise exception 'event_winner_invalid'; end if;
    if w.user_id <> p_user and e.visibility <> 'private'
       and (select count(*) from public.event_attendees where event_id = p_event) >= 3 then
      perform public.game_award(w.user_id, 'winner');
    end if;
  end loop;

  if cardinality(p_media) > 0 then
    select count(*) into pictures from public.media_attachments where target_type = 'event' and target_id = p_event
      and media_id is distinct from e.cover_media_id;
    if pictures + cardinality(p_media) > 10 then raise exception 'too_many_images'; end if;
    insert into public.media_attachments(media_id, target_type, target_id, position)
      select m.id, 'event', p_event, pictures + i.ordinality
        from unnest(p_media) with ordinality as i(id, ordinality)
        join public.media m on m.id = i.id
       where m.uploader_id = p_user and m.deleted_at is null and m.visibility = 'public';
    get diagnostics attached = row_count;
    if attached <> cardinality(p_media) then raise exception 'upload_missing'; end if;
  end if;

  update public.events set results = btrim(p_text), results_at = coalesce(results_at, now()) where id = p_event;
  if first_time then
    for w in select user_id from public.event_attendees where event_id = p_event and user_id <> p_user loop
      perform public.queue_community_notification(w.user_id, 'events', 'event_results', 'event', p_event,
        'event:' || p_event::text || ':results');
    end loop;
  end if;
end $$;

revoke execute on function public.event_save(uuid, uuid, text, text, text, timestamptz, integer, text, text, text, integer, text,
  uuid, uuid, uuid, uuid, integer, boolean, boolean), public.event_results_save(uuid, uuid, text, jsonb, uuid[])
  from public, anon, authenticated;
grant execute on function public.event_save(uuid, uuid, text, text, text, timestamptz, integer, text, text, text, integer, text,
  uuid, uuid, uuid, uuid, integer, boolean, boolean), public.event_results_save(uuid, uuid, text, jsonb, uuid[]) to service_role;
