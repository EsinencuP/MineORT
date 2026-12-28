-- Leadership (ranks 1 to 5) may pin a guild discussion, a member (rank 6) may not.
begin;

do $$
declare
  fixture_guild uuid;
  fixture_user uuid;
  fixture_rank uuid;
  allowed boolean;
begin
  insert into public.guilds (slug, name, tag) values ('pin-fixture', 'Pin fixture', 'PINFX')
    returning id into fixture_guild;
  for lvl in 1..6 loop
    insert into public.users (display_name) values ('Pin rank ' || lvl) returning id into fixture_user;
    insert into public.access_memberships (user_id, status) values (fixture_user, 'approved');
    insert into public.guild_ranks (guild_id, level, name) values (fixture_guild, lvl, 'Rank ' || lvl)
      returning id into fixture_rank;
    insert into public.guild_members (guild_id, user_id, rank_id)
      values (fixture_guild, fixture_user, fixture_rank);
    begin
      perform public.community_add_comment(
        fixture_user, 'guild', fixture_guild, 'Pinned note', null, array[]::text[], true);
      allowed := true;
    exception when raise_exception then
      if sqlerrm <> 'forbidden' then raise; end if;
      allowed := false;
    end;
    if allowed <> (lvl <= 5) then
      raise exception 'test: rank % got pin right %', lvl, allowed;
    end if;
    -- without the pin every active member may write
    perform public.community_add_comment(
      fixture_user, 'guild', fixture_guild, 'Plain note', null, array[]::text[], false);
  end loop;
end $$;

rollback;
