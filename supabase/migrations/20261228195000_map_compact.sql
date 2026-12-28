-- Smaller map storage. Every explored chunk used to be a row of its own: the keys and the index took
-- more space than the chunk itself. Now map_chunks is only an inbox for new chunks. When the tile of
-- a region is drawn, its chunks move into one packed picture of the surface and leave the inbox.

alter table public.map_regions add column surface bytea;
-- version of every merged chunk, element (cz & 31) * 32 + (cx & 31) + 1: a late or repeated chunk is
-- recognised after its row is gone
alter table public.map_regions add column chunk_versions bigint[];

create or replace function public.map_ingest_chunks(p_server_id uuid, p_chunks jsonb)
returns table (out_dim text, out_cx integer, out_cz integer, out_stored boolean)
language plpgsql security definer set search_path = '' as $$
begin
  -- regions first, chunks second: the same order as in map_store_tile, so the two cannot block each other
  perform 1 from public.map_regions r
   where r.server_id = p_server_id
     and (r.dim, r.rx, r.rz) in (
       select e ->> 'dim', ((e ->> 'cx')::integer >> 5) + n.x, ((e ->> 'cz')::integer >> 5) + n.z
         from jsonb_array_elements(p_chunks) e, (values (0, 0), (1, 0), (0, 1)) n(x, z))
   order by r.dim, r.rx, r.rz for update;

  return query
  with incoming as (
    select e ->> 'dim' as dim,
           (e ->> 'cx')::integer as cx,
           (e ->> 'cz')::integer as cz,
           (e ->> 'codec')::smallint as codec,
           (e ->> 'version')::bigint as version,
           decode(e ->> 'data', 'base64') as data
    from jsonb_array_elements(p_chunks) as e
  ), upserted as (
    insert into public.map_chunks as c (server_id, dim, cx, cz, codec, version, data)
    select p_server_id, i.dim, i.cx, i.cz, i.codec, i.version, i.data from incoming i
      left join public.map_regions r on r.server_id = p_server_id and r.dim = i.dim
       and r.rx = i.cx >> 5 and r.rz = i.cz >> 5
     where i.version > coalesce(r.chunk_versions[(i.cz & 31) * 32 + (i.cx & 31) + 1], -1)
    order by i.dim, i.cx, i.cz
    on conflict (server_id, dim, cx, cz) do update
      set codec = excluded.codec, version = excluded.version, data = excluded.data, updated_at = now()
      where c.version < excluded.version
    returning c.dim, c.cx, c.cz, c.rx, c.rz
  ), borders as (
    select u.dim, u.rx + 1 as rx, u.rz from upserted u where (u.cx & 31) = 31
    union
    select u.dim, u.rx, u.rz + 1 as rz from upserted u where (u.cz & 31) = 31
  ), affected as (
    select u.dim, u.rx, u.rz from upserted u
    union
    select r.dim, r.rx, r.rz from borders b
      join public.map_regions r on r.server_id = p_server_id and r.dim = b.dim
        and r.rx = b.rx and r.rz = b.rz
  ), dirtied as (
    insert into public.map_regions (server_id, dim, rx, rz)
    select p_server_id, a.dim, a.rx, a.rz from affected a order by a.dim, a.rx, a.rz
    on conflict (server_id, dim, rx, rz) do update set dirty = true, dirty_at = clock_timestamp()
    returning 1
  )
  select i.dim, i.cx, i.cz,
         exists (select 1 from upserted u where u.dim = i.dim and u.cx = i.cx and u.cz = i.cz)
  from incoming i;
end
$$;

-- With p_surface the chunks that are drawn into it leave the inbox. Nothing can be lost: the tile is
-- refused when a chunk has arrived after the build read the inbox (dirty_at has changed).
drop function public.map_store_tile(uuid, text, integer, integer, timestamptz, text, bigint);
create function public.map_store_tile(
  p_server_id uuid, p_dim text, p_rx integer, p_rz integer,
  p_dirty_at timestamptz, p_tile text, p_version bigint, p_surface text default null
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  versions bigint[];
  c record;
begin
  update public.map_regions
    set tile = decode(p_tile, 'base64'),
        surface = coalesce(decode(p_surface, 'base64'), surface),
        built_version = greatest(p_version, built_version + 1),
        dirty = false,
        built_at = now()
    where server_id = p_server_id and dim = p_dim and rx = p_rx and rz = p_rz
      and dirty and dirty_at = p_dirty_at
    returning coalesce(chunk_versions, array_fill(-1::bigint, array[1024])) into versions;
  if not found then return false; end if;
  if p_surface is not null then
    for c in
      delete from public.map_chunks m where m.server_id = p_server_id and m.dim = p_dim and m.rx = p_rx and m.rz = p_rz
      returning m.cx, m.cz, m.version
    loop
      versions[(c.cz & 31) * 32 + (c.cx & 31) + 1] := c.version;
    end loop;
    update public.map_regions set chunk_versions = versions
     where server_id = p_server_id and dim = p_dim and rx = p_rx and rz = p_rz;
  end if;
  return true;
end
$$;
revoke execute on function public.map_store_tile(uuid, text, integer, integer, timestamptz, text, bigint, text)
  from public, anon, authenticated;
grant execute on function public.map_store_tile(uuid, text, integer, integer, timestamptz, text, bigint, text)
  to service_role;

-- What is stored now moves over region by region as the map is viewed.
update public.map_regions set dirty = true, dirty_at = clock_timestamp();
