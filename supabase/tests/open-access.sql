-- Open access: a nickname and the rules are enough, and the server gets the nickname at once.
begin;
do $$
declare
  ann uuid := gen_random_uuid(); bob uuid := gen_random_uuid(); rules uuid; first uuid; code text; cat uuid := gen_random_uuid();
begin
  insert into public.users(id, display_name, site_role) values (ann, 'Ann', 'player');
  insert into public.users(id, display_name, account_status) values (bob, 'Bob', 'banned');
  insert into public.bridge_servers(name) values ('Open');
  -- nothing published yet: a nickname is enough
  delete from public.rules_acceptances;
  delete from public.rules_versions;
  insert into public.users(id, display_name) values (cat, 'Cat');
  perform public.reserve_nickname(cat, 'Cat_open_test');
  perform public.join_open(cat);
  if public.admitted_nickname(cat) is distinct from 'Cat_open_test' then raise exception 'test: held up without rules'; end if;

  insert into public.rules_versions(version_major, version_minor, body, published_by)
  values (2000000000, 0, 'Be kind.', ann) returning id into rules;

  begin perform public.join_open(ann); code := 'let in'; exception when others then code := sqlerrm; end;
  if code <> 'rules_required' then raise exception 'test: without the rules: %', code; end if;
  perform public.accept_rules(ann, rules);
  begin perform public.join_open(ann); code := 'let in'; exception when others then code := sqlerrm; end;
  if code <> 'nick_required' then raise exception 'test: without a nickname: %', code; end if;

  perform public.reserve_nickname(ann, 'Ann_open_test');
  perform public.submit_application(ann, 'Please');
  first := public.join_open(ann);
  if public.join_open(ann) <> first then raise exception 'test: a second press made another admission'; end if;
  if public.admitted_nickname(ann) is distinct from 'Ann_open_test' then raise exception 'test: not admitted'; end if;
  if exists (select 1 from public.applications where user_id = ann and status = 'pending') then
    raise exception 'test: the application still waits'; end if;
  if (select count(*) from public.server_actions a join public.bridge_servers s on s.id = a.server_id
       where a.user_id = ann and a.type = 'whitelist.add' and s.name = 'Open') <> 1 then
    raise exception 'test: the server did not get the nickname once'; end if;
  if (select count(*) from public.audit_log where actor_id = ann and action = 'access.joined') <> 1 then
    raise exception 'test: no audit entry'; end if;

  begin perform public.join_open(bob); code := 'let in'; exception when others then code := sqlerrm; end;
  if code <> 'account_not_active' then raise exception 'test: a banned player: %', code; end if;
end $$;
rollback;
