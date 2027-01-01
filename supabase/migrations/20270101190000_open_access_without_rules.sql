-- Open access while no rules are published: there is nothing to accept, so nobody is held up.
-- As soon as the first version is out, newcomers have to accept it again.
create or replace function public.join_open(p_user uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  m record;
  mid uuid;
begin
  perform public.assert_active_user(p_user);
  if exists (select 1 from public.rules_versions) and not public.rules_accepted(p_user) then
    raise exception 'rules_required' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.minecraft_identities
                  where user_id = p_user and binding_status in ('reserved', 'confirmed')) then
    raise exception 'nick_required' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtext('player_access:' || p_user::text));
  select id, status into m from public.access_memberships
   where user_id = p_user and status in ('pending', 'approved', 'suspended');
  if found then
    -- the second press of the button
    if m.status = 'approved' then return m.id; end if;
    raise exception 'already_member' using errcode = 'P0001';
  end if;

  update public.applications set status = 'withdrawn' where user_id = p_user and status = 'pending';
  insert into public.access_memberships (user_id, status, decided_at)
  values (p_user, 'approved', now()) returning id into mid;
  perform public.write_audit(p_user, 'access.joined', jsonb_build_object('membership_id', mid));
  perform public.sync_player_access(p_user);
  return mid;
end $$;
revoke all on function public.join_open(uuid) from public, anon, authenticated;
grant execute on function public.join_open(uuid) to service_role;
