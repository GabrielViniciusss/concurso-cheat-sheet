-- A published exam belongs to the bank: its uploader can no longer delete the booklet or the answer key from
-- Storage (they still can while the exam is in review, or for files no exam points at).
drop policy "provas bucket: uploader deletes" on storage.objects;
create policy "provas bucket: uploader deletes" on storage.objects for delete to authenticated
  using (
    bucket_id = 'provas'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (
      select 1 from public.prior_exams e
      where e.status = 'published' and (e.booklet_path = objects.name or e.answer_key_path = objects.name)
    )
  );
