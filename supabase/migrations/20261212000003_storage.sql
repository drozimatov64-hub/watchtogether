-- Storage buckets and policies.
-- Files live under "<user_id>/<random>.<ext>"; users can only write inside their own folder.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp']),
  ('room-covers', 'room-covers', true, 5242880, array['image/png', 'image/jpeg', 'image/webp']),
  ('room-media', 'room-media', false, 52428800, array['video/mp4', 'video/webm'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- avatars + covers: public buckets (served without a SELECT policy), owner-writable
create policy "wt_owner_insert_images" on storage.objects for insert to authenticated
  with check (
    bucket_id in ('avatars', 'room-covers')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "wt_owner_update_images" on storage.objects for update to authenticated
  using (
    bucket_id in ('avatars', 'room-covers')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id in ('avatars', 'room-covers')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "wt_owner_delete_images" on storage.objects for delete to authenticated
  using (
    bucket_id in ('avatars', 'room-covers')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- room-media: private. Owner manages own uploads; viewers get short-lived signed URLs minted
-- by the server after it verifies room membership.
create policy "wt_owner_select_media" on storage.objects for select to authenticated
  using (bucket_id = 'room-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "wt_owner_insert_media" on storage.objects for insert to authenticated
  with check (bucket_id = 'room-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "wt_owner_update_media" on storage.objects for update to authenticated
  using (bucket_id = 'room-media' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'room-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "wt_owner_delete_media" on storage.objects for delete to authenticated
  using (bucket_id = 'room-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
