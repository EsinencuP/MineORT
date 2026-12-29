-- Events of the game server that the site could not read, and leaving a game account by the player.

-- The server forgets an event after the answer, so the site keeps what it refused. After the site
-- is corrected the administrator reads the same events again: their ids stop a second copy.
create table public.bridge_event_failures (
  id          uuid primary key default gen_random_uuid(),
  server_id   uuid not null references public.bridge_servers (id) on delete cascade,
  event_id    text not null check (length(event_id) between 1 and 64),
  type        text not null check (length(type) <= 64),
  payload     jsonb not null,
  received_at timestamptz not null default now(),
  unique (server_id, event_id)
);
create index bridge_event_failures_time_idx on public.bridge_event_failures (received_at);
alter table public.bridge_event_failures enable row level security;
revoke all on public.bridge_event_failures from public, anon, authenticated;
grant select, insert, update, delete on public.bridge_event_failures to service_role;

-- Keeps up to 500 events of a server for 30 days; large ones are kept without their contents.
create function public.bridge_keep_failures(p_server uuid, p_events jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.bridge_event_failures where received_at < now() - interval '30 days';
  insert into public.bridge_event_failures (server_id, event_id, type, payload)
  select p_server, left(coalesce(nullif(j ->> 'event_id', ''), md5(j::text)), 64), left(coalesce(j ->> 'type', ''), 64),
         case when octet_length(j::text) <= 8192 then j else '{}'::jsonb end
    from jsonb_array_elements(p_events) j
   where jsonb_typeof(j) = 'object'
   limit greatest(0, 500 - (select count(*) from public.bridge_event_failures where server_id = p_server))
  on conflict do nothing;
end $$;

-- The player leaves the game account: the site stops connecting anything from the game with them
-- until a new code. The nickname stays theirs, so nobody else can take it meanwhile.
create function public.unlink_game(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare ident public.minecraft_identities%rowtype;
begin
  perform public.assert_active_user(p_user);
  update public.minecraft_identities
     set game_identity = 'unconfirmed', binding_status = 'reserved', mc_uuid = null
   where user_id = p_user and binding_status = 'confirmed' returning * into ident;
  if not found then raise exception 'identity_not_confirmed' using errcode = 'P0001'; end if;
  delete from public.game_login_codes where identity_id = ident.id;
  perform public.write_audit(p_user, 'identity.unlinked',
    jsonb_build_object('user_id', p_user, 'nickname', ident.nickname));
end $$;

do $$
declare f text;
begin
  foreach f in array array['bridge_keep_failures(uuid, jsonb)', 'unlink_game(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
