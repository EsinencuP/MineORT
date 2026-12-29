-- Announcements to many players at once, news for the staff, sign-up by the organiser's approval,
-- the guest book of a place and the chronicle of the world.

-- ---- one message for many players ----

-- An inbox entry for each player and a delivery only for those who want one: an announcement to
-- everybody must not stand in the queue before the reminders. The choice of a player is
-- channels -> kind -> channel, then channels -> category -> channel, then p_telegram (the default of
-- the kind); src/lib/community/preferences.ts keeps the same order.
create function public.announce(p_users uuid[], p_category text, p_kind text, p_type text, p_target uuid,
  p_key text, p_telegram boolean default false)
returns void language sql set search_path = '' as $$
  with fresh as (
    insert into public.community_notifications(user_id, category, kind, target_type, target_id, dedupe_key)
    select u, p_category, p_kind, p_type, p_target, p_key from unnest(p_users) u
    on conflict (user_id, dedupe_key) do nothing
    returning id, user_id
  )
  insert into public.notification_deliveries(notification_id, channel, next_attempt_at)
  select f.id, c.channel, now()
    from fresh f
    cross join (values ('telegram'), ('minecraft')) c(channel)
    left join public.notification_preferences p on p.user_id = f.user_id
   where coalesce(p.channels -> p_kind ->> c.channel, p.channels -> p_category ->> c.channel,
           case when c.channel = 'telegram' then p_telegram::text end) = 'true'
     and (c.channel <> 'telegram' or exists (
       select 1 from public.telegram_bot_links b where b.user_id = f.user_id and b.status = 'connected'));
$$;

create function public.active_members() returns uuid[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(u.id), '{}') from public.users u
    join public.access_memberships m on m.user_id = u.id and m.status = 'approved'
   where u.account_status = 'active';
$$;

create function public.active_staff() returns uuid[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(id), '{}') from public.users
   where account_status = 'active' and site_role in ('moderator', 'admin');
$$;

-- ---- the official Telegram group ----

-- Only what everybody may see gets here. The site sends it when the group is set up; a post older than
-- a day is no news and is left alone.
create table public.telegram_group_posts (
  target_type     text not null check (target_type in ('event', 'post', 'week')),
  target_id       uuid not null,
  created_at      timestamptz not null default now(),
  attempts        integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  sent_at         timestamptz,
  primary key (target_type, target_id)
);

create function public.claim_group_posts(p_limit integer)
returns table (target_type text, target_id uuid)
language sql set search_path = '' as $$
  with due as (
    select g.target_type, g.target_id from public.telegram_group_posts g
     where g.sent_at is null and g.attempts < 5 and g.next_attempt_at <= now()
       and g.created_at > now() - interval '1 day'
     order by g.created_at limit p_limit for update skip locked
  )
  update public.telegram_group_posts g
     set attempts = g.attempts + 1, next_attempt_at = now() + make_interval(mins => 2 * (g.attempts + 1))
    from due where g.target_type = due.target_type and g.target_id = due.target_id
  returning g.target_type, g.target_id;
$$;

-- ---- new events ----

-- An event is announced once: when it is created, or when its author opens a draft.
create function public.event_announce_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.visibility = 'private' or new.cancelled_at is not null or new.starts_at <= now()
     or (tg_op = 'UPDATE' and old.visibility <> 'private') then
    return null;
  end if;
  perform public.announce(
    array(select u from unnest(public.active_members()) u where u <> new.organizer_id and public.event_visible(u, new)),
    'events', 'event_announced', 'event', new.id, 'event:' || new.id::text || ':announced');
  if new.visibility = 'public' then
    insert into public.telegram_group_posts(target_type, target_id) values ('event', new.id) on conflict do nothing;
  end if;
  return null;
end $$;
create trigger events_announce after insert or update of visibility on public.events
  for each row execute function public.event_announce_trigger();

-- ---- official news ----

-- A moderator marks a piece of news as important: everybody is told.
create function public.announce_news(p_actor uuid, p_post uuid) returns void
language plpgsql set search_path = '' as $$
begin
  perform public.assert_active_role(p_actor, array['moderator', 'admin']);
  if not exists (select 1 from public.posts where id = p_post and kind = 'news' and visibility = 'public'
                   and moderation_status = 'approved' and deleted_at is null) then
    raise exception 'post_not_found';
  end if;
  perform public.announce(array_remove(public.active_members(), p_actor), 'news', 'announcement', 'post', p_post,
    'news:' || p_post::text);
  insert into public.telegram_group_posts(target_type, target_id) values ('post', p_post) on conflict do nothing;
end $$;

-- ---- applications and complaints ----

create function public.application_news_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'pending' then
      perform public.announce(public.active_staff(), 'staff', 'staff_application', 'application', new.id,
        'application:' || new.id::text, true);
    end if;
    return null;
  end if;
  if old.status <> 'pending' or new.status = 'pending' then return null; end if;
  -- somebody has dealt with it: the others need not look
  update public.community_notifications set removed_at = now()
   where kind = 'staff_application' and target_id = new.id and removed_at is null;
  if new.status in ('approved', 'rejected') then
    perform public.queue_community_notification(new.user_id, 'progress', 'application_decided', 'application', new.id,
      'application:' || new.id::text || ':' || new.status);
  end if;
  return null;
end $$;
create trigger applications_news after insert or update of status on public.applications
  for each row execute function public.application_news_trigger();

create function public.report_news_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    -- several complaints about one thing are one message
    perform public.announce(public.active_staff(), 'staff', 'staff_report', 'report', new.id,
      concat_ws(':', 'report', new.target_type, new.target_id, to_char(now(), 'YYYYMMDD')), true);
  elsif new.status <> 'open' then
    update public.community_notifications set removed_at = now()
     where kind = 'staff_report' and target_id = new.id and removed_at is null;
  end if;
  return null;
end $$;
create trigger reports_news after insert or update of status on public.moderation_reports
  for each row execute function public.report_news_trigger();
create index community_notifications_staff_idx on public.community_notifications (target_id)
  where category = 'staff';

-- ---- sign-up by approval ----

create table public.event_requests (
  event_id   uuid not null references public.events (id) on delete cascade,
  user_id    uuid not null references public.users (id),
  created_at timestamptz not null default clock_timestamp(),
  primary key (event_id, user_id)
);
create index event_requests_user_idx on public.event_requests (user_id);

create or replace function public.event_signup(p_user uuid, p_event uuid, p_action text, p_staff boolean, p_hold_seconds integer)
returns void language plpgsql set search_path = '' as $$
declare
  e public.events;
  offer timestamptz;
begin
  select * into e from public.events where id = p_event for update;
  if not found then raise exception 'event_not_found'; end if;
  if p_action in ('leave', 'leave_waitlist') then
    if p_action = 'leave' then
      delete from public.event_attendees where event_id = e.id and user_id = p_user;
      delete from public.event_requests where event_id = e.id and user_id = p_user;
    end if;
    delete from public.event_waitlist where event_id = e.id and user_id = p_user;
    perform public.event_promote_waitlist(e.id, p_hold_seconds);
    return;
  end if;
  perform public.assert_member_or_staff(p_user);
  if not public.event_visible(p_user, e, p_staff) then raise exception 'event_not_found'; end if;
  if e.cancelled_at is not null then raise exception 'event_cancelled'; end if;
  if e.starts_at <= now() then raise exception 'event_past'; end if;
  if exists (select 1 from public.event_attendees where event_id = e.id and user_id = p_user) then
    raise exception 'event_already_joined';
  end if;
  -- the organiser has already chosen those who were invited
  if e.approval and p_action in ('join', 'waitlist') and p_user <> e.organizer_id
     and not exists (select 1 from public.event_invitations where event_id = e.id and user_id = p_user) then
    insert into public.event_requests(event_id, user_id) values (e.id, p_user) on conflict do nothing;
    if found then
      perform public.queue_community_notification(e.organizer_id, 'events', 'event_request', 'event', e.id,
        concat('event:', e.id, ':request:', p_user));
    end if;
    return;
  end if;
  perform public.event_promote_waitlist(e.id, p_hold_seconds);
  select offered_until into offer from public.event_waitlist where event_id = e.id and user_id = p_user;
  if p_action = 'confirm' and offer is null then raise exception 'event_offer_expired'; end if;
  if p_action = 'waitlist' then
    insert into public.event_waitlist(event_id, user_id) values (e.id, p_user) on conflict do nothing;
    perform public.event_promote_waitlist(e.id, p_hold_seconds);
    return;
  end if;
  if p_action not in ('join', 'confirm') then raise exception 'event_invalid'; end if;
  if offer is null and e.seats_limit is not null and
     (select count(*) from public.event_attendees where event_id = e.id) +
     (select count(*) from public.event_waitlist where event_id = e.id and offered_until is not null) >= e.seats_limit then
    raise exception 'event_full';
  end if;
  insert into public.event_attendees(event_id, user_id) values (e.id, p_user);
  delete from public.event_waitlist where event_id = e.id and user_id = p_user;
end $$;

create function public.event_request_answer(p_user uuid, p_event uuid, p_player uuid, p_accept boolean)
returns void language plpgsql set search_path = '' as $$
declare e public.events;
begin
  perform public.assert_member_or_staff(p_user);
  select * into e from public.events where id = p_event and organizer_id = p_user for update;
  if not found then raise exception 'event_not_found'; end if;
  if e.cancelled_at is not null then raise exception 'event_cancelled'; end if;
  if e.starts_at <= now() then raise exception 'event_past'; end if;
  delete from public.event_requests where event_id = e.id and user_id = p_player;
  if not found then raise exception 'event_request_gone'; end if;
  if not p_accept then
    perform public.queue_community_notification(p_player, 'events', 'event_declined', 'event', e.id,
      concat('event:', e.id, ':declined:', extract(epoch from now())));
    return;
  end if;
  if not exists (select 1 from public.users u join public.access_memberships m on m.user_id = u.id
                  where u.id = p_player and u.account_status = 'active' and m.status = 'approved') then
    raise exception 'event_request_gone';
  end if;
  if e.seats_limit is not null and
     (select count(*) from public.event_attendees where event_id = e.id) +
     (select count(*) from public.event_waitlist where event_id = e.id and offered_until > now()) >= e.seats_limit then
    raise exception 'event_full';
  end if;
  insert into public.event_attendees(event_id, user_id) values (e.id, p_player) on conflict do nothing;
  delete from public.event_waitlist where event_id = e.id and user_id = p_player;
end $$;

drop function public.event_signup_summary(uuid[], uuid);
create function public.event_signup_summary(p_ids uuid[], p_user uuid)
returns table (event_id uuid, attendees integer, joined boolean, reserved integer, waiting boolean,
  offered_until timestamptz, requested boolean, requests integer)
language sql stable set search_path = '' as $$
  select e.id,
    (select count(*)::integer from public.event_attendees a where a.event_id = e.id),
    exists (select 1 from public.event_attendees a where a.event_id = e.id and a.user_id = p_user),
    (select count(*)::integer from public.event_waitlist w where w.event_id = e.id and w.offered_until > now()),
    exists (select 1 from public.event_waitlist w where w.event_id = e.id and w.user_id = p_user
      and (w.offered_until is null or w.offered_until > now())),
    (select w.offered_until from public.event_waitlist w where w.event_id = e.id and w.user_id = p_user and w.offered_until > now()),
    exists (select 1 from public.event_requests r where r.event_id = e.id and r.user_id = p_user),
    case when e.organizer_id = p_user then
      (select count(*)::integer from public.event_requests r where r.event_id = e.id) else 0 end
  from public.events e where e.id = any(p_ids)
$$;

-- ---- the guest book of a place on the map ----

alter table public.community_comments drop constraint community_comments_target_type_check,
  add constraint community_comments_target_type_check
    check (target_type in ('post', 'event', 'project', 'guild', 'build', 'marker'));

create or replace function public.community_thread_visible(uid uuid, p_type text, tid uuid)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(case p_type
    when 'post' then exists (select 1 from public.posts p where p.id = tid and p.deleted_at is null
      and p.moderation_status = 'approved' and (
        (p.visibility = 'public' and (uid is not null or p.kind = 'news')) or
        (p.visibility = 'private' and p.author_id = uid and exists (
          select 1 from public.users u where u.id = uid and u.account_status = 'active' and
            (u.site_role in ('admin','moderator') or exists (
              select 1 from public.access_memberships a where a.user_id = uid and a.status = 'approved'))))))
    when 'event' then exists (select 1 from public.events e where e.id = tid and public.event_visible(uid,e))
    when 'project' then uid is not null and exists (select 1 from public.projects p where p.id = tid and p.status <> 'cancelled')
    when 'build' then uid is not null and exists (select 1 from public.builds b where b.id = tid
      and b.deleted_at is null and b.moderation_status = 'approved')
    when 'marker' then uid is not null and exists (select 1 from public.map_markers m where m.id = tid
      and m.deleted_at is null and m.visibility = 'public' and m.moderation_status = 'approved')
    when 'guild' then exists (select 1 from public.guilds g
      join public.guild_members gm on gm.guild_id = g.id and gm.status = 'active' and gm.user_id = uid
      join public.access_memberships a on a.user_id = uid and a.status = 'approved'
      where g.id = tid and g.status = 'active')
    else false end, false)
$$;

create function public.marker_comments_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.community_comments where target_type = 'marker' and target_id = old.id;
  delete from public.community_thread_reads where target_type = 'marker' and target_id = old.id;
  return null;
end $$;
create trigger map_markers_comments after delete on public.map_markers
  for each row execute function public.marker_comments_trigger();

-- ---- the chronicle ----

-- What happened in the world, newest first. p_rank: 0 a guest, 1 a player (see community_members).
-- p_articles: [{code, kind, covers}], the same list as in wiki_facts. Nothing here has coordinates.
create function public.world_chronicle(p_rank integer, p_articles jsonb, p_kinds text[], p_before timestamptz, p_limit integer)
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
  )
  select * from lines l
   where l.kind = any(p_kinds) and l.at < coalesce(p_before, now())
   order by l.at desc, l.target limit least(p_limit, 100);
$$;

-- ---- the week in numbers ----

create table public.weekly_summaries (
  id         uuid primary key default gen_random_uuid(),
  week       text not null unique,
  starts_at  timestamptz not null,
  numbers    jsonb not null,
  created_at timestamptz not null default now()
);

-- Called every minute; on Monday from 10:00 it closes the week that has ended, once. A week when
-- nothing happened is closed without a message.
create function public.close_week(p_now timestamptz default now()) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  here timestamp := p_now at time zone 'Europe/Chisinau';
  this_week text := to_char(here, 'IYYY-"W"IW');
  till timestamptz := date_trunc('week', here) at time zone 'Europe/Chisinau';
  since timestamptz := (date_trunc('week', here) - interval '7 days') at time zone 'Europe/Chisinau';
  numbers jsonb;
  sid uuid;
begin
  if extract(isodow from here) <> 1 or extract(hour from here) < 10 then return false; end if;
  if exists (select 1 from public.weekly_summaries where week = this_week) then return false; end if;
  select jsonb_build_object(
    'players', (select count(distinct user_id) from public.game_stat_batches where occurred_at >= since and occurred_at < till),
    'builds', (select count(*) from public.builds where created_at >= since and created_at < till
                and deleted_at is null and moderation_status = 'approved'),
    'projects', (select count(*) from public.projects where completed_at >= since and completed_at < till and status = 'done'),
    'events', (select count(*) from public.events where starts_at >= since and starts_at < till
                and cancelled_at is null and visibility in ('public', 'signed_in')),
    'discoveries', (select count(*) from (select 1 from public.game_discoveries group by kind, code
                     having min(discovered_at) >= since and min(discovered_at) < till) f)
  ) into numbers;
  insert into public.weekly_summaries(week, starts_at, numbers) values (this_week, since, numbers)
    on conflict do nothing returning id into sid;
  if sid is null then return false; end if;
  delete from public.telegram_group_posts where created_at < now() - interval '30 days';
  if not exists (select 1 from jsonb_each_text(numbers) n where n.value::bigint > 0) then return false; end if;
  perform public.announce(public.active_members(), 'news', 'weekly_summary', 'week', sid, 'week:' || this_week);
  insert into public.telegram_group_posts(target_type, target_id) values ('week', sid);
  return true;
end $$;

-- ---- what the queue looks like, for the administrator ----

create function public.delivery_report() returns table (channel text, kind text, delivered bigint, stopped bigint,
  waiting bigint, late bigint, last_delivered timestamptz)
language sql stable set search_path = '' as $$
  select d.channel, n.kind,
         count(*) filter (where d.delivered_at > now() - interval '7 days'),
         count(*) filter (where d.stopped_at > now() - interval '7 days'),
         count(*) filter (where d.delivered_at is null and d.stopped_at is null and n.removed_at is null),
         count(*) filter (where d.channel = 'telegram' and d.delivered_at is null and d.stopped_at is null
           and n.removed_at is null and d.attempts > 0 and n.due_at < now() - interval '15 minutes'),
         max(d.delivered_at)
    from public.notification_deliveries d
    join public.community_notifications n on n.id = d.notification_id
   group by d.channel, n.kind;
$$;

do $$
declare f text;
begin
  foreach f in array array['telegram_group_posts', 'event_requests', 'weekly_summaries'] loop
    execute format('alter table public.%I enable row level security', f);
    execute format('revoke all on public.%I from public, anon, authenticated', f);
    execute format('grant select, insert, update, delete on public.%I to service_role', f);
  end loop;
  foreach f in array array[
    'announce(uuid[], text, text, text, uuid, text, boolean)', 'active_members()', 'active_staff()',
    'claim_group_posts(integer)', 'event_announce_trigger()', 'announce_news(uuid, uuid)',
    'application_news_trigger()', 'report_news_trigger()', 'event_request_answer(uuid, uuid, uuid, boolean)',
    'event_signup_summary(uuid[], uuid)', 'marker_comments_trigger()',
    'world_chronicle(integer, jsonb, text[], timestamptz, integer)', 'close_week(timestamptz)', 'delivery_report()'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
