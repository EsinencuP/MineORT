-- The End joins the Overworld and the Nether on the map.
do $$
declare
  t text;
begin
  foreach t in array array['map_chunks', 'map_regions', 'map_markers', 'map_trail_points', 'game_discovered_regions'] loop
    execute format($f$alter table public.%I drop constraint %I, add constraint %2$I check (dim in ('overworld', 'nether', 'end'))$f$, t, t || '_dim_check');
  end loop;
end
$$;
