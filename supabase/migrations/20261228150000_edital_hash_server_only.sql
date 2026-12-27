-- edital_sha256 says which PDF a concurso's edital is: /admin/concursos groups copies by it and the edital reading
-- offers to join the public concurso with the same one. Written by a user, a copy could claim a real edital's hash
-- (shown as "the same PDF" next to the real one, and offered to whoever sends the real file). Only the server writes
-- it now, from the bytes of a file in the caller's own folder (src/lib/exams/edital-hash.ts). edital_version only
-- publish_edital_version changes (it is what notifies the members).
revoke insert (edital_sha256) on table public.exams from authenticated;
revoke update (edital_sha256, edital_version) on table public.exams from authenticated;
revoke insert (edital_sha256) on table public.exam_edital_versions from authenticated;

-- A PDF swapped straight through the API would keep the old file's hash: clear it. current_user, not auth.role():
-- inside publish_edital_version (security definer) the session is still 'authenticated' but the function writes
-- the new hash itself.
create function public.exams_clear_hash_on_new_edital()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' and new.edital_path is distinct from old.edital_path then
    new.edital_sha256 := null;
  end if;
  return new;
end;
$$;

create trigger exams_clear_hash_on_new_edital before update of edital_path on public.exams
  for each row execute function public.exams_clear_hash_on_new_edital();
