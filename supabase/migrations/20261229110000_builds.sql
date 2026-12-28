-- Builds: a page about something a player has built, with pictures, co-authors and a place on the map.
--
-- The place is a marker of the Atlas map. The site shows it only to those who may see that marker, so
-- a build never tells more about a place than the map does. A co-author appears after they agree.

create table public.builds (
  id                uuid primary key default gen_random_uuid(),
  author_id         uuid not null references public.users (id),
  title             text not null check (length(btrim(title)) between 3 and 120),
  description       text not null default '' check (length(description) <= 2000),
  category          text not null default 'other'
                    check (category in ('home', 'farm', 'public', 'road', 'decor', 'redstone', 'other')),
  marker_id         uuid references public.map_markers (id) on delete set null,
  project_id        uuid references public.projects (id) on delete set null,
  moderation_status text not null default 'approved' check (moderation_status in ('approved', 'hidden')),
  moderation_reason text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz
);
create index builds_recent_idx on public.builds (created_at desc) where deleted_at is null;
create index builds_author_idx on public.builds (author_id, created_at desc) where deleted_at is null;
create index builds_marker_idx on public.builds (marker_id) where marker_id is not null;
create index builds_project_idx on public.builds (project_id) where project_id is not null;

create table public.build_authors (
  build_id   uuid not null references public.builds (id) on delete cascade,
  user_id    uuid not null references public.users (id),
  accepted   boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (build_id, user_id)
);
create index build_authors_user_idx on public.build_authors (user_id);

create table public.build_likes (
  build_id   uuid not null references public.builds (id) on delete cascade,
  user_id    uuid not null references public.users (id),
  created_at timestamptz not null default now(),
  primary key (build_id, user_id)
);

alter table public.builds enable row level security;
alter table public.build_authors enable row level security;
alter table public.build_likes enable row level security;
revoke all on public.builds, public.build_authors, public.build_likes from public, anon, authenticated;
grant select, insert, update, delete on public.builds, public.build_authors, public.build_likes to service_role;

alter table public.media_attachments drop constraint media_attachments_target_type_check,
  add constraint media_attachments_target_type_check check (target_type in ('post', 'gallery', 'marker', 'guild', 'event', 'build'));
alter table public.community_comments drop constraint community_comments_target_type_check,
  add constraint community_comments_target_type_check check (target_type in ('post', 'event', 'project', 'guild', 'build'));
alter table public.community_bookmarks drop constraint community_bookmarks_target_type_check,
  add constraint community_bookmarks_target_type_check check (target_type in ('post', 'media', 'marker', 'build'));
alter table public.moderation_reports drop constraint moderation_reports_target_type_check,
  add constraint moderation_reports_target_type_check check (target_type in ('post', 'media', 'marker', 'comment', 'sms', 'build'));
alter table public.posts drop constraint posts_linked_type_check,
  add constraint posts_linked_type_check check (linked_type in ('marker', 'event', 'project', 'guild', 'collection', 'build'));

-- What a player may tie their build or project to: their own marker or a public one.
create function public.marker_usable(p_user uuid, p_marker uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from public.map_markers m where m.id = p_marker and m.deleted_at is null
    and (m.author_id = p_user or (m.visibility = 'public' and m.moderation_status = 'approved')))
$$;

-- Creates (p_build is null) or changes a build. Pictures are added in the same transaction, so a build
-- never appears without the pictures its author sent.
create function public.build_save(p_actor uuid, p_build uuid, p_title text, p_description text, p_category text,
  p_marker uuid, p_project uuid, p_media uuid[])
returns uuid language plpgsql set search_path = '' as $$
declare
  b public.builds;
  bid uuid := p_build;
  pictures integer := 0;
  attached integer;
begin
  perform public.assert_member_or_staff(p_actor);
  if p_build is not null then
    select * into b from public.builds where id = p_build and author_id = p_actor and deleted_at is null for update;
    if not found then raise exception 'build_not_found'; end if;
  end if;
  if p_marker is not null and p_marker is distinct from b.marker_id and not public.marker_usable(p_actor, p_marker)
    then raise exception 'build_marker_invalid'; end if;
  if p_project is not null and p_project is distinct from b.project_id and not exists (
    select 1 from public.projects p where p.id = p_project and p.status <> 'cancelled' and (p.author_id = p_actor
      or exists (select 1 from public.project_supporters s where s.project_id = p.id and s.user_id = p_actor)))
    then raise exception 'build_project_invalid'; end if;

  if p_build is null then
    if not public.hit_rate_limit('build:' || p_actor::text, 86400, 10) then raise exception 'build_rate_limited'; end if;
    insert into public.builds(author_id, title, description, category, marker_id, project_id)
      values (p_actor, btrim(p_title), btrim(p_description), p_category, p_marker, p_project) returning id into bid;
  else
    update public.builds set title = btrim(p_title), description = btrim(p_description), category = p_category,
      marker_id = p_marker, project_id = p_project, updated_at = now() where id = bid;
    select count(*) into pictures from public.media_attachments where target_type = 'build' and target_id = bid;
  end if;

  if cardinality(p_media) > 0 then
    if pictures + cardinality(p_media) > 10 then raise exception 'too_many_images'; end if;
    insert into public.media_attachments(media_id, target_type, target_id, position)
      select m.id, 'build', bid, pictures + i.ordinality - 1
        from unnest(p_media) with ordinality as i(id, ordinality)
        join public.media m on m.id = i.id
       where m.uploader_id = p_actor and m.deleted_at is null and m.visibility = 'public';
    get diagnostics attached = row_count;
    if attached <> cardinality(p_media) then raise exception 'upload_missing'; end if;
  end if;
  return bid;
end $$;

create function public.build_invite(p_actor uuid, p_build uuid, p_user uuid)
returns void language plpgsql set search_path = '' as $$
begin
  perform 1 from public.builds where id = p_build and author_id = p_actor and deleted_at is null for update;
  if not found then raise exception 'build_not_found'; end if;
  if p_user = p_actor or not exists (select 1 from public.users u
      join public.access_memberships a on a.user_id = u.id and a.status = 'approved'
     where u.id = p_user and u.account_status = 'active') then raise exception 'build_author_invalid'; end if;
  if (select count(*) from public.build_authors where build_id = p_build) >= 10 then raise exception 'build_authors_limit'; end if;
  if not public.hit_rate_limit('build-invite:' || p_actor::text, 3600, 20) then raise exception 'post_rate_limited'; end if;
  insert into public.build_authors(build_id, user_id) values (p_build, p_user) on conflict do nothing;
  if found then
    perform public.queue_community_notification(p_user, 'social', 'build_invited', 'build', p_build, 'build:' || p_build::text || ':invited');
  end if;
end $$;

-- Puts or takes away the mark; the author hears about it once a day at most.
create function public.build_like(p_user uuid, p_build uuid)
returns boolean language plpgsql set search_path = '' as $$
declare owner_id uuid;
begin
  select author_id into owner_id from public.builds
   where id = p_build and deleted_at is null and moderation_status = 'approved';
  if not found then raise exception 'build_not_found'; end if;
  delete from public.build_likes where build_id = p_build and user_id = p_user;
  if found then return false; end if;
  insert into public.build_likes(build_id, user_id) values (p_build, p_user) on conflict do nothing;
  if owner_id <> p_user then
    perform public.queue_community_notification(owner_id, 'social', 'post_reactions', 'build', p_build,
      concat('build-like:', p_build, ':', current_date));
  end if;
  return true;
end $$;

-- The three functions below get one more kind of object; the rest of them is as before.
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
    when 'guild' then exists (select 1 from public.guilds g
      join public.guild_members gm on gm.guild_id = g.id and gm.status = 'active' and gm.user_id = uid
      join public.access_memberships a on a.user_id = uid and a.status = 'approved'
      where g.id = tid and g.status = 'active')
    else false end, false)
$$;

create or replace function public.community_add_comment(p_user uuid, p_type text, p_target uuid, p_body text, p_parent uuid,
  p_mentions text[], p_pinned boolean)
returns uuid language plpgsql set search_path = '' as $$
declare cid uuid;
declare parent_user uuid;
declare recipient uuid;
begin
  perform public.assert_member_or_staff(p_user);
  if not public.community_thread_visible(p_user, p_type, p_target) then raise exception 'thread_not_found'; end if;
  if not public.hit_rate_limit('comment:' || p_user::text, 60, 8) then raise exception 'post_rate_limited'; end if;
  if p_parent is not null then
    select author_id into parent_user from public.community_comments
      where id = p_parent and target_type = p_type and target_id = p_target and hidden_at is null;
    if not found then raise exception 'thread_not_found'; end if;
  end if;
  if p_pinned and (p_type <> 'guild' or not exists (select 1 from public.guild_members
    where guild_id = p_target and user_id = p_user and status = 'active' and rank_level <= 5))
    then raise exception 'forbidden'; end if;
  insert into public.community_comments(target_type,target_id,author_id,parent_id,body,pinned)
    values(p_type,p_target,p_user,p_parent,p_body,p_pinned) returning id into cid;
  for recipient in
    select distinct r.uid from (
      select parent_user as uid
      union all
      select author_id from public.posts where p_type = 'post' and id = p_target
      union all
      select organizer_id from public.events where p_type = 'event' and id = p_target
      union all
      select author_id from public.projects where p_type = 'project' and id = p_target
      union all
      select author_id from public.builds where p_type = 'build' and id = p_target
      union all
      select user_id from public.build_authors where p_type = 'build' and build_id = p_target and accepted
      union all
      select user_id from public.minecraft_identities where lower(nickname) = any(p_mentions)
        and binding_status = 'confirmed'
    ) r where r.uid <> p_user and public.community_thread_visible(r.uid, p_type, p_target)
  loop
    perform public.queue_community_notification(recipient, 'social', 'comment_reply', 'comment', cid, 'comment:' || cid::text);
  end loop;
  return cid;
end $$;

create or replace function public.purge_expired_data() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  n bigint;
  done jsonb := '{}'::jsonb;
begin
  update public.security_events set ip = null where ip is not null and at < now() - interval '30 days';
  get diagnostics n = row_count; done := done || jsonb_build_object('event_ips', n);
  delete from public.security_events where at < now() - interval '180 days';
  get diagnostics n = row_count; done := done || jsonb_build_object('security_events', n);
  delete from public.audit_log where at < now() - interval '1 year';
  get diagnostics n = row_count; done := done || jsonb_build_object('audit_log', n);

  -- sessions of a deleted account are personal data with no purpose left
  delete from public.user_sessions s
   where s.expires_at < now() - interval '7 days'
      or exists (select 1 from public.users u where u.id = s.user_id and u.account_status = 'deleted');
  get diagnostics n = row_count; done := done || jsonb_build_object('sessions', n);
  update public.user_sessions set ip = null where ip is not null and created_at < now() - interval '30 days';
  get diagnostics n = row_count; done := done || jsonb_build_object('session_ips', n);
  delete from public.login_states where expires_at < now() - interval '7 days';
  get diagnostics n = row_count; done := done || jsonb_build_object('login_states', n);
  delete from public.test_login_tokens where used_at < now() - interval '30 days';
  delete from public.rate_limit_counters where window_start < now() - interval '1 day';
  get diagnostics n = row_count; done := done || jsonb_build_object('rate_limits', n);
  delete from public.bridge_nonces where seen_at < now() - interval '5 minutes';

  delete from public.server_events where received_at < now() - interval '90 days';
  get diagnostics n = row_count; done := done || jsonb_build_object('server_events', n);
  delete from public.game_stat_batches where occurred_at < now() - interval '90 days';
  update public.server_actions set retry_of = null
   where retry_of in (select id from public.server_actions where finished_at < now() - interval '1 year');
  delete from public.server_action_attempts
   where action_id in (select id from public.server_actions where finished_at < now() - interval '1 year');
  delete from public.server_actions where finished_at < now() - interval '1 year';
  get diagnostics n = row_count; done := done || jsonb_build_object('server_actions', n);

  delete from public.notification_deliveries
   where coalesce(delivered_at, stopped_at) < now() - interval '90 days';
  get diagnostics n = row_count; done := done || jsonb_build_object('deliveries', n);
  delete from public.community_notifications where due_at < now() - interval '180 days';
  get diagnostics n = row_count; done := done || jsonb_build_object('notifications', n);
  delete from public.sms_reply_tokens where expires_at < now() - interval '1 day';

  -- a post deleted by its author: hidden at once, gone after 30 days together with what hangs on it
  with gone as (
    delete from public.posts where deleted_at < now() - interval '30 days' returning id
  ), comments as (
    delete from public.community_comments where target_type = 'post' and target_id in (select id from gone)
  ), attachments as (
    delete from public.media_attachments where target_type = 'post' and target_id in (select id from gone)
  ), bookmarks as (
    delete from public.community_bookmarks where target_type = 'post' and target_id in (select id from gone)
  ), reads as (
    delete from public.community_thread_reads where target_type = 'post' and target_id in (select id from gone)
  )
  select count(*) into n from gone;
  done := done || jsonb_build_object('posts', n);
  with gone as (
    delete from public.builds where deleted_at < now() - interval '30 days' returning id
  ), comments as (
    delete from public.community_comments where target_type = 'build' and target_id in (select id from gone)
  ), attachments as (
    delete from public.media_attachments where target_type = 'build' and target_id in (select id from gone)
  ), bookmarks as (
    delete from public.community_bookmarks where target_type = 'build' and target_id in (select id from gone)
  ), reads as (
    delete from public.community_thread_reads where target_type = 'build' and target_id in (select id from gone)
  )
  select count(*) into n from gone;
  done := done || jsonb_build_object('builds', n);
  delete from public.map_markers where deleted_at < now() - interval '30 days';
  get diagnostics n = row_count; done := done || jsonb_build_object('markers', n);

  delete from public.deletion_tombstones
   where purge_after < now() and not (banned and (ban_until is null or ban_until > now()));
  get diagnostics n = row_count; done := done || jsonb_build_object('tombstones', n);
  delete from public.app_errors where last_seen_at < now() - interval '30 days';
  delete from public.ops_alerts where not active and last_sent_at < now() - interval '30 days';
  return done;
end $$;

revoke execute on function public.marker_usable(uuid, uuid), public.build_save(uuid, uuid, text, text, text, uuid, uuid, uuid[]),
  public.build_invite(uuid, uuid, uuid), public.build_like(uuid, uuid) from public, anon, authenticated;
grant execute on function public.marker_usable(uuid, uuid), public.build_save(uuid, uuid, text, text, text, uuid, uuid, uuid[]),
  public.build_invite(uuid, uuid, uuid), public.build_like(uuid, uuid) to service_role;
