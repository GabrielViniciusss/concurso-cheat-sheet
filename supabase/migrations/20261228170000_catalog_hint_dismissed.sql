-- The "já está no catálogo" line in the header of a private copy (decision 0013) stayed for as long as the copy did.
-- The person can now dismiss it: the catalog concurso it pointed at is stored, so a different match shows it again.
-- The full section on "Sobre o concurso" stays.
alter table public.user_exams
  add column catalog_hint_dismissed uuid references public.exams (id) on delete set null;

comment on column public.user_exams.catalog_hint_dismissed is
  'Catalog concurso whose "already in the catalog" header line the person dismissed for this private copy.';

grant update (catalog_hint_dismissed) on table public.user_exams to authenticated;
