-- Only the backend reads the heartbeat snapshot and checks who may see each player.
alter table public.bridge_servers
  add column live_snapshot jsonb check (jsonb_typeof(live_snapshot) = 'object');
