-- The editais and provas buckets let anyone who sees a row read the file the row points to. A person could create a
-- row of their own pointing at someone else's file and read it; only the random file names prevented that. Now a
-- path written by a signed-in person must be in their own folder (<user id>/...), as materials.file_path already
-- is. Admins and the service role stay free; a path left unchanged is not checked again.

create or replace function public.paths_in_own_folder()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  col text;
  new_path text;
begin
  if auth.role() is distinct from 'authenticated' or public.is_admin() then
    return new;
  end if;
  foreach col in array tg_argv loop
    new_path := to_jsonb(new) ->> col;
    if new_path is not null
      and (tg_op = 'INSERT' or new_path is distinct from to_jsonb(old) ->> col)
      and split_part(new_path, '/', 1) is distinct from (select auth.uid())::text then
      raise exception 'O arquivo % precisa estar na sua própria pasta', col using errcode = '42501';
    end if;
  end loop;
  return new;
end;
$$;

comment on function public.paths_in_own_folder() is
  'Trigger: the path columns named in the arguments must start with the caller''s user id (admins and service role exempt)';

create trigger exams_paths_in_own_folder before insert or update of edital_path on public.exams
  for each row execute function public.paths_in_own_folder('edital_path');
create trigger prior_exams_paths_in_own_folder before insert or update of booklet_path, answer_key_path on public.prior_exams
  for each row execute function public.paths_in_own_folder('booklet_path', 'answer_key_path');
create trigger mock_exams_paths_in_own_folder before insert or update of sheet_path on public.mock_exams
  for each row execute function public.paths_in_own_folder('sheet_path');
