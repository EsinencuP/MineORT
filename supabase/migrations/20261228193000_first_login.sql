-- First login: the player proves that the nickname in the game and the account on the site belong
-- to the same person. The game shows a one-time code, the player types it in the cabinet.
-- Somebody who joins under a foreign nickname sees a code too, but cannot use it: a code works
-- only in the cabinet of the nickname's owner.

create table public.game_login_codes (
  id          uuid primary key,
  identity_id uuid not null references public.minecraft_identities (id) on delete cascade,
  server_id   uuid not null references public.bridge_servers (id) on delete cascade,
  mc_uuid     uuid not null,
  code_hash   text not null, -- sha256 of "id:code"
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_at     timestamptz
);
create index game_login_codes_identity_idx on public.game_login_codes (identity_id, expires_at desc);
create index game_login_codes_server_idx on public.game_login_codes (server_id);
alter table public.game_login_codes enable row level security;
revoke all on public.game_login_codes from anon, authenticated;

-- What the game server needs to know about players who are online: [{"uuid", "nickname"}].
--   confirmed    the owner of the nickname has confirmed this player
--   unconfirmed  admitted, but the code has not been entered yet
--   mismatch     confirmed with another player id (the server changed its login mode)
--   unknown      no admitted player with exactly this nickname (added to the whitelist by hand)
create function public.bridge_login_states(p_players jsonb)
returns table (out_uuid uuid, out_identity uuid, out_state text)
language sql stable security definer set search_path = '' as $$
  select p.uuid, i.id,
         case when i.id is null then 'unknown'
              when i.game_identity <> 'confirmed' then 'unconfirmed'
              when i.mc_uuid = p.uuid then 'confirmed'
              else 'mismatch' end
    from jsonb_to_recordset(p_players) p(uuid uuid, nickname text)
    left join lateral (
      select mi.id, mi.game_identity, mi.mc_uuid from public.minecraft_identities mi
       where mi.binding_status in ('reserved', 'confirmed') and mi.nickname = p.nickname
         and public.admitted_nickname(mi.user_id) = mi.nickname
    ) i on true;
$$;

-- A new code replaces the earlier ones of the same nickname.
create function public.bridge_issue_login_code(p_id uuid, p_server uuid, p_identity uuid, p_uuid uuid, p_code_hash text)
returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare until_ts timestamptz := now() + interval '5 minutes';
begin
  delete from public.game_login_codes where identity_id = p_identity or expires_at < now() - interval '1 day';
  insert into public.game_login_codes (id, identity_id, server_id, mc_uuid, code_hash, expires_at)
  values (p_id, p_identity, p_server, p_uuid, p_code_hash, until_ts);
  return until_ts;
end $$;

-- Returns 'ok' or an error code. A wrong code is not an exception: the attempt has to be counted,
-- and an exception would undo the count.
create function public.confirm_game_login(p_user uuid, p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  ident public.minecraft_identities%rowtype;
  c public.game_login_codes%rowtype;
begin
  perform public.assert_active_user(p_user);
  select * into ident from public.minecraft_identities
   where user_id = p_user and binding_status in ('reserved', 'confirmed') for update;
  if not found or public.admitted_nickname(p_user) is null then return 'nick_required'; end if;
  if ident.game_identity = 'confirmed' then return 'ok'; end if;
  if not public.hit_rate_limit('game_code:' || p_user::text, 600, 5) then return 'game_code_attempts'; end if;

  select * into c from public.game_login_codes
   where identity_id = ident.id and used_at is null and expires_at > now()
   order by created_at desc limit 1 for update;
  if not found then return 'game_code_expired'; end if;
  if c.code_hash <> encode(sha256(convert_to(c.id::text || ':' || coalesce(p_code, ''), 'UTF8')), 'hex') then
    return 'game_code_wrong';
  end if;
  -- the map and the statistics find a player by this id, so it can belong to one nickname only
  if exists (select 1 from public.minecraft_identities o
              where o.mc_uuid = c.mc_uuid and o.binding_status = 'confirmed' and o.id <> ident.id) then
    return 'game_code_conflict';
  end if;

  update public.game_login_codes set used_at = now() where id = c.id;
  update public.minecraft_identities
     set mc_uuid = c.mc_uuid, binding_status = 'confirmed', game_identity = 'confirmed', has_game_history = true
   where id = ident.id;
  perform public.write_audit(p_user, 'identity.confirmed',
    jsonb_build_object('user_id', p_user, 'nickname', ident.nickname, 'server_id', c.server_id));
  return 'ok';
end $$;

-- ---- administrator tools ----

-- The owner has to enter a new code at the next login. For a lost password or a disputed nickname.
create function public.admin_reset_identity(p_actor uuid, p_user uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare nick text;
begin
  perform public.assert_active_role(p_actor, array['admin']);
  if length(btrim(coalesce(p_reason, ''))) = 0 then raise exception 'reason_required' using errcode = 'P0001'; end if;
  update public.minecraft_identities
     set game_identity = 'unconfirmed', binding_status = 'reserved', mc_uuid = null
   where user_id = p_user and binding_status = 'confirmed' returning nickname into nick;
  if nick is null then raise exception 'identity_not_confirmed' using errcode = 'P0001'; end if;
  perform public.write_audit(p_actor, 'identity.reset',
    jsonb_build_object('user_id', p_user, 'nickname', nick, 'reason', btrim(p_reason)));
end $$;

-- The old nickname leaves the server and rests in quarantine if somebody has played under it.
-- The game keeps inventory and progress by nickname, so they stay with the old one.
create function public.admin_change_nickname(p_actor uuid, p_user uuid, p_nick text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare old_nick text;
begin
  perform public.assert_active_role(p_actor, array['admin']);
  perform public.assert_active_user(p_user);
  if length(btrim(coalesce(p_reason, ''))) = 0 then raise exception 'reason_required' using errcode = 'P0001'; end if;
  if p_nick is null or p_nick !~ '^[A-Za-z0-9_]{3,16}$' then raise exception 'nick_invalid_format' using errcode = 'P0001'; end if;
  if exists (select 1 from public.minecraft_identities
              where lower(nickname) = lower(p_nick) and user_id <> p_user and binding_status in ('reserved', 'confirmed')) then
    raise exception 'nick_taken' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.minecraft_identities
              where lower(nickname) = lower(p_nick) and user_id <> p_user
                and binding_status = 'released' and has_game_history and quarantine_until > now()) then
    raise exception 'nick_quarantined' using errcode = 'P0001';
  end if;
  select nickname into old_nick from public.minecraft_identities
   where user_id = p_user and binding_status in ('reserved', 'confirmed');
  if old_nick = p_nick then raise exception 'nick_unchanged' using errcode = 'P0001'; end if;
  perform public.release_nickname(p_user, null);
  begin
    insert into public.minecraft_identities (user_id, nickname) values (p_user, p_nick);
  exception when unique_violation then
    raise exception 'nick_taken' using errcode = 'P0001';
  end;
  perform public.sync_player_access(p_user);
  perform public.write_audit(p_actor, 'identity.nickname_changed',
    jsonb_build_object('user_id', p_user, 'old', old_nick, 'new', p_nick, 'reason', btrim(p_reason)));
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'bridge_login_states(jsonb)', 'bridge_issue_login_code(uuid, uuid, uuid, uuid, text)',
    'confirm_game_login(uuid, text)', 'admin_reset_identity(uuid, uuid, text)',
    'admin_change_nickname(uuid, uuid, text, text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
