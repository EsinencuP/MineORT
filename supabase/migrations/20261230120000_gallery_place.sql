-- A picture of the gallery can say which place of the map it shows.
alter table public.media_attachments
  add column place_id uuid references public.map_markers (id) on delete set null,
  add constraint media_attachments_place_check check (place_id is null or target_type = 'gallery');
create index media_attachments_place_idx
  on public.media_attachments (place_id) where place_id is not null;
