-- The common chat: who may write, repeats, the limit and the order.
begin;
do $$
declare
  player uuid := gen_random_uuid(); newcomer uuid := gen_random_uuid(); banned uuid := gen_random_uuid();
  op uuid := gen_random_uuid(); first record; again record; who uuid;
begin
  insert into public.users(id, display_name) values (player,'Player'),(newcomer,'Newcomer'),(banned,'Banned');
  insert into public.access_memberships(user_id, status) values (player,'approved'),(newcomer,'approved'),(banned,'approved');
  insert into public.minecraft_identities(user_id, nickname, mc_uuid, binding_status, game_identity) values
    (player,'ChatPlayer',gen_random_uuid(),'confirmed','confirmed'),
    (newcomer,'ChatNewcomer',null,'reserved','unconfirmed'),
    (banned,'ChatBanned',gen_random_uuid(),'confirmed','confirmed');
  update public.users set account_status = 'banned' where id = banned;

  select * into first from public.chat_say(player, 'hello', 'game', op, 3);
  if not first.fresh or first.body <> 'hello' then raise exception 'test: the message was not stored'; end if;
  select * into again from public.chat_say(player, 'hello', 'game', op, 3);
  if again.fresh or again.id <> first.id then raise exception 'test: a repeat became a second message'; end if;

  foreach who in array array[newcomer, banned] loop
    begin
      perform public.chat_say(who, 'let me in', 'site', gen_random_uuid(), 3);
      raise exception 'test: a stranger wrote to the chat';
    exception when raise_exception then
      if sqlerrm <> 'chat_forbidden' then raise; end if;
    end;
  end loop;

  select * into again from public.chat_say(player, 'two', 'site', gen_random_uuid(), 3);
  if again.id <= first.id then raise exception 'test: numbers do not grow'; end if;
  perform public.chat_say(player, 'three', 'telegram', gen_random_uuid(), 3);
  begin
    perform public.chat_say(player, 'four', 'site', gen_random_uuid(), 3);
    raise exception 'test: no limit';
  exception when raise_exception then
    if sqlerrm <> 'chat_rate_limited' then raise; end if;
  end;
end $$;
rollback;
