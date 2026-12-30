-- Private messages reached nobody: everyone accepted them only from the guild and from the players
-- allowed one by one. Everybody who plays here was let in by the administration, so from now on a player
-- who has chosen nothing accepts messages from all of them. A choice made earlier stays as it is.
alter table public.sms_preferences alter column receive_mode set default 'all';

create or replace function public.sms_allowed(sender uuid, recipient uuid)
returns boolean language sql stable set search_path = '' as $$
  select sender <> recipient
    and (select count(*) from public.minecraft_identities mi
      join public.users u on u.id = mi.user_id and u.account_status = 'active'
      join public.access_memberships a on a.user_id = mi.user_id and a.status = 'approved'
      where mi.user_id in (sender, recipient) and mi.binding_status = 'confirmed'
        and mi.game_identity = 'confirmed') = 2
    and not exists (select 1 from public.sms_contacts c where c.relation = 'block'
      and ((c.owner_id = sender and c.contact_id = recipient) or (c.owner_id = recipient and c.contact_id = sender)))
    and case coalesce((select receive_mode from public.sms_preferences where user_id = recipient), 'all')
      when 'all' then true
      when 'limited' then exists (select 1 from public.sms_contacts
        where owner_id = recipient and contact_id = sender and relation = 'allow')
        or exists (select 1 from public.guild_members g1 join public.guild_members g2 using (guild_id)
          join public.guilds g on g.id = g1.guild_id and g.status = 'active'
          where g1.user_id = sender and g2.user_id = recipient and g1.status = 'active' and g2.status = 'active')
      else false end
$$;
