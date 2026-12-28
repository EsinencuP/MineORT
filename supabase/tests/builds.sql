-- Builds: who may save one, whose marker and pictures it takes, co-authors, likes, comments and cleanup.
begin;
do $$
declare
  ann uuid := gen_random_uuid(); bob uuid := gen_random_uuid(); cat uuid := gen_random_uuid();
  own_marker uuid; private_marker uuid; pic uuid; foreign_pic uuid; bid uuid; code text;
begin
  insert into public.users(id, display_name) values (ann, 'Ann'), (bob, 'Bob'), (cat, 'Cat');
  insert into public.access_memberships(user_id, status, decided_at) values (ann, 'approved', now()), (bob, 'approved', now());
  insert into public.map_markers(author_id, dim, x, z, name, icon) values (ann, 'overworld', 1, 1, 'Mill', 'house') returning id into own_marker;
  insert into public.map_markers(author_id, dim, x, z, name, icon) values (bob, 'overworld', 9, 9, 'Secret', 'house') returning id into private_marker;
  insert into public.media(uploader_id, storage_key, bytes, width, height) values (ann, 'a/1', 10, 10, 10) returning id into pic;
  insert into public.media(uploader_id, storage_key, bytes, width, height) values (bob, 'b/1', 10, 10, 10) returning id into foreign_pic;

  begin perform public.build_save(cat, null, 'Tower', '', 'other', null, null, '{}'); code := 'ok';
  exception when raise_exception then code := sqlerrm; end;
  if code <> 'forbidden' then raise exception 'a stranger saved a build: %', code; end if;
  begin perform public.build_save(ann, null, 'Tower', '', 'other', private_marker, null, '{}'); code := 'ok';
  exception when raise_exception then code := sqlerrm; end;
  if code <> 'build_marker_invalid' then raise exception 'a private marker of another player: %', code; end if;
  begin perform public.build_save(ann, null, 'Tower', '', 'other', null, null, array[foreign_pic]); code := 'ok';
  exception when raise_exception then code := sqlerrm; end;
  if code <> 'upload_missing' or exists (select 1 from public.builds) then raise exception 'a foreign picture: %', code; end if;

  bid := public.build_save(ann, null, '  Mill  ', 'Wheat', 'farm', own_marker, null, array[pic]);
  if (select title from public.builds where id = bid) <> 'Mill'
     or (select count(*) from public.media_attachments where target_type = 'build' and target_id = bid) <> 1 then raise exception 'saved wrong'; end if;
  begin perform public.build_save(bob, bid, 'Stolen', '', 'farm', null, null, '{}'); code := 'ok';
  exception when raise_exception then code := sqlerrm; end;
  if code <> 'build_not_found' then raise exception 'another player changed a build: %', code; end if;

  -- a co-author has to agree and has to be a member
  begin perform public.build_invite(ann, bid, cat); code := 'ok'; exception when raise_exception then code := sqlerrm; end;
  if code <> 'build_author_invalid' then raise exception 'a stranger became an author: %', code; end if;
  perform public.build_invite(ann, bid, bob);
  perform public.build_invite(ann, bid, bob);
  if (select accepted from public.build_authors where build_id = bid and user_id = bob)
     or (select count(*) from public.community_notifications where user_id = bob and kind = 'build_invited') <> 1 then raise exception 'invitation'; end if;

  -- comments: the co-author hears about them only after agreeing
  perform public.community_add_comment(ann, 'build', bid, 'First', null, '{}', false);
  if exists (select 1 from public.community_notifications where user_id = bob and kind = 'comment_reply') then raise exception 'too early'; end if;
  update public.build_authors set accepted = true where build_id = bid;
  perform public.community_add_comment(ann, 'build', bid, 'Second', null, '{}', false);
  if (select count(*) from public.community_notifications where user_id = bob and kind = 'comment_reply') <> 1 then raise exception 'co-author notice'; end if;

  if not public.build_like(bob, bid) or public.build_like(bob, bid) or not public.build_like(bob, bid) then raise exception 'like toggle'; end if;
  if (select count(*) from public.build_likes where build_id = bid) <> 1
     or (select count(*) from public.community_notifications where user_id = ann and kind = 'post_reactions') <> 1 then raise exception 'likes'; end if;

  update public.builds set moderation_status = 'hidden' where id = bid;
  if public.community_thread_visible(bob, 'build', bid) then raise exception 'a hidden build has an open discussion'; end if;

  update public.builds set deleted_at = now() - interval '31 days' where id = bid;
  perform public.purge_expired_data();
  if exists (select 1 from public.builds) or exists (select 1 from public.community_comments where target_type = 'build')
     or exists (select 1 from public.media_attachments where target_type = 'build') then raise exception 'cleanup left something'; end if;
end $$;
rollback;
