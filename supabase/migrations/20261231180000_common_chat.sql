-- One chat for the game, the site and Telegram: what is written in one place is seen in all of them.
create table public.chat_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  source text not null check (source in ('game', 'site', 'telegram')),
  body text not null check (char_length(body) between 1 and 256),
  -- the same message sent twice after a lost answer is one message
  operation_id uuid not null unique,
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references public.users(id) on delete set null
);
create index chat_messages_author_idx on public.chat_messages(user_id);
create index chat_messages_removed_by_idx on public.chat_messages(removed_by) where removed_by is not null;
alter table public.chat_messages enable row level security;
revoke all on public.chat_messages from public, anon, authenticated;
grant select, insert, update on public.chat_messages to service_role;

-- Only those who play here: an active account, the admission and a confirmed nickname.
create function public.chat_say(p_user uuid, p_body text, p_source text, p_operation uuid, p_per_minute integer)
returns table(id bigint, user_id uuid, source text, body text, created_at timestamptz, fresh boolean)
language plpgsql set search_path = '' as $$
#variable_conflict use_column
begin
  -- one at a time: numbers appear in their order, so a reader who asks for "after 7" never misses 6
  perform pg_advisory_xact_lock(hashtextextended('common chat', 0));
  return query select m.id, m.user_id, m.source, m.body, m.created_at, false
    from public.chat_messages m where m.operation_id = p_operation and m.user_id = p_user;
  if found then return; end if;
  if not exists (
    select 1 from public.minecraft_identities i
    join public.users u on u.id = i.user_id and u.account_status = 'active'
    join public.access_memberships a on a.user_id = i.user_id and a.status = 'approved'
    where i.user_id = p_user and i.binding_status = 'confirmed' and i.game_identity = 'confirmed'
  ) then raise exception 'chat_forbidden'; end if;
  if not public.hit_rate_limit('chat:' || p_user::text, 60, p_per_minute) then
    raise exception 'chat_rate_limited'; end if;
  return query insert into public.chat_messages as m (user_id, source, body, operation_id)
    values (p_user, p_source, p_body, p_operation)
    returning m.id, m.user_id, m.source, m.body, m.created_at, true;
end $$;
revoke all on function public.chat_say(uuid, text, text, uuid, integer) from public, anon, authenticated;
grant execute on function public.chat_say(uuid, text, text, uuid, integer) to service_role;

-- /chat in the bot: until then plain words of this person go to the chat.
alter table public.telegram_bot_links add column chat_until timestamptz;

-- The site signs a token with this mark for those who may read the chat.
create policy "the common chat is heard by its members"
  on realtime.messages for select to authenticated
  using (extension = 'broadcast' and realtime.topic() = 'chat' and auth.jwt()->>'mo_chat' = '1');
