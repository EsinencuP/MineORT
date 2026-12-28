-- Guild ranks run from 1 (owner) to 6 (member), so "leadership" is rank_level <= 5, the same rule
-- as capsFor() on the site. The first version compared the other way round: the owner could not pin
-- a guild discussion and ordinary members could. Only that condition changes here.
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
      select user_id from public.minecraft_identities where lower(nickname) = any(p_mentions)
        and binding_status = 'confirmed'
    ) r where r.uid <> p_user and public.community_thread_visible(r.uid, p_type, p_target)
  loop
    perform public.queue_community_notification(recipient, 'social', 'comment_reply', 'comment', cid, 'comment:' || cid::text);
  end loop;
  return cid;
end $$;
