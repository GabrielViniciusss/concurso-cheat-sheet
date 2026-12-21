-- Stage 4, part 1: the shared question bank.
--
-- One list of matérias and assuntos for every banca (subjects -> subject_topics); edital topics and questions point
-- at it, so a question from an old exam serves a concurso with a different edital. Prior exams (prova anterior) are
-- uploaded by users, extracted by code and checked by the uploader before anyone else sees them. Questions are
-- original (from an exam), ai (inédita, stage 5) or manual (private to whoever typed them in).

-- Accent- and case-insensitive key for names typed by people ("Língua Portuguesa" = "lingua  portuguesa").
create or replace function public.fold_text(value text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select regexp_replace(
    lower(translate(trim(value),
      'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîïóòôõöúùûüç',
      'AAAAAEEEEIIIIOOOOOUUUUCaaaaaeeeeiiiiooooouuuuc')),
    '\s+', ' ', 'g');
$$;

grant execute on function public.fold_text(text) to authenticated, service_role;

-- Matérias and assuntos (shared) --------------------------------------------------------------

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 160),
  created_at timestamptz not null default now()
);

create unique index subjects_name_key on public.subjects (public.fold_text(name));
alter table public.subjects enable row level security;
revoke all on table public.subjects from anon, authenticated;
grant select on table public.subjects to authenticated;
grant all on table public.subjects to service_role;
create policy "subjects: signed-in users read" on public.subjects for select to authenticated using (true);

create table public.subject_topics (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 300),
  created_at timestamptz not null default now()
);

create unique index subject_topics_name_key on public.subject_topics (subject_id, public.fold_text(name));
alter table public.subject_topics enable row level security;
revoke all on table public.subject_topics from anon, authenticated;
grant select on table public.subject_topics to authenticated;
grant all on table public.subject_topics to service_role;
create policy "subject_topics: signed-in users read" on public.subject_topics for select to authenticated using (true);

-- Users never insert into the list directly: these find a name (ignoring accents and case) or add it.
create or replace function public.ensure_subject(subject_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean text := nullif(regexp_replace(trim(subject_name), '\s+', ' ', 'g'), '');
  found uuid;
begin
  if clean is null then
    return null;
  end if;
  select id into found from public.subjects where public.fold_text(name) = public.fold_text(clean);
  if found is null then
    insert into public.subjects (name) values (left(clean, 160))
    on conflict (public.fold_text(name)) do nothing
    returning id into found;
    if found is null then
      select id into found from public.subjects where public.fold_text(name) = public.fold_text(clean);
    end if;
  end if;
  return found;
end;
$$;

create or replace function public.ensure_subject_topic(target_subject uuid, topic_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean text := nullif(regexp_replace(trim(topic_name), '\s+', ' ', 'g'), '');
  found uuid;
begin
  if clean is null or target_subject is null then
    return null;
  end if;
  select id into found from public.subject_topics
  where subject_id = target_subject and public.fold_text(name) = public.fold_text(clean);
  if found is null then
    insert into public.subject_topics (subject_id, name) values (target_subject, left(clean, 300))
    on conflict (subject_id, public.fold_text(name)) do nothing
    returning id into found;
    if found is null then
      select id into found from public.subject_topics
      where subject_id = target_subject and public.fold_text(name) = public.fold_text(clean);
    end if;
  end if;
  return found;
end;
$$;

revoke all on function public.ensure_subject(text) from public, anon;
revoke all on function public.ensure_subject_topic(uuid, text) from public, anon;
grant execute on function public.ensure_subject(text) to authenticated, service_role;
grant execute on function public.ensure_subject_topic(uuid, text) to authenticated, service_role;

-- Edital topics point at the list: the matéria by name, automatically; the assunto when someone links it.
alter table public.edital_topics
  add column subject_id uuid references public.subjects (id) on delete set null,
  add column subject_topic_id uuid references public.subject_topics (id) on delete set null;

create index edital_topics_subject_idx on public.edital_topics (subject_id);
grant update (subject_topic_id) on table public.edital_topics to authenticated;

create or replace function public.edital_topic_subject()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.subject_id := public.ensure_subject(new.discipline);
  return new;
end;
$$;

revoke all on function public.edital_topic_subject() from public, anon, authenticated;

create trigger edital_topics_subject
  before insert or update of discipline on public.edital_topics
  for each row execute function public.edital_topic_subject();

update public.edital_topics set subject_id = public.ensure_subject(discipline);

-- Bancas: an admin can hide every original question of one, keeping the answer history.
alter table public.bancas add column originals_hidden boolean not null default false;

-- Prior exams (shared once published) -----------------------------------------------------------

create type public.question_format as enum ('multiple_choice', 'true_false');
create type public.prior_exam_status as enum ('review', 'published');

create table public.prior_exams (
  id uuid primary key default gen_random_uuid(),
  banca_id uuid not null references public.bancas (id) on delete restrict,
  year smallint not null check (year between 1980 and 2100),
  organization text not null check (char_length(trim(organization)) between 1 and 160),
  role text not null check (char_length(trim(role)) between 1 and 200),
  official_url text check (official_url is null or official_url ~* '^https?://'),
  format public.question_format not null,
  booklet_path text not null,
  booklet_sha256 text not null check (booklet_sha256 ~ '^[0-9a-f]{64}$'),
  booklet_name text check (booklet_name is null or char_length(booklet_name) <= 200),
  answer_key_path text,
  answer_key_section text check (answer_key_section is null or char_length(answer_key_section) <= 400),
  status public.prior_exam_status not null default 'review',
  hidden boolean not null default false,
  uploaded_by uuid default auth.uid() references auth.users (id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on column public.prior_exams.booklet_path is 'Object name in the provas bucket: <uploader id>/<file>.pdf';
comment on column public.prior_exams.booklet_sha256 is 'Same file twice is recognized and not processed again';
create unique index prior_exams_booklet_sha256_key on public.prior_exams (booklet_sha256);
create unique index prior_exams_booklet_path_key on public.prior_exams (booklet_path);
create index prior_exams_uploaded_by_idx on public.prior_exams (uploaded_by);
create index prior_exams_banca_idx on public.prior_exams (banca_id, year);

alter table public.prior_exams enable row level security;
create trigger prior_exams_set_updated_at before update on public.prior_exams
  for each row execute function public.set_updated_at();

create or replace function public.prior_exam_published_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published' and old.status is distinct from 'published' then
    new.published_at := now();
  end if;
  return new;
end;
$$;

create trigger prior_exams_published_at before update of status on public.prior_exams
  for each row execute function public.prior_exam_published_at();

revoke all on table public.prior_exams from anon, authenticated;
grant select, delete on table public.prior_exams to authenticated;
grant insert (banca_id, year, organization, role, official_url, format, booklet_path, booklet_sha256, booklet_name,
  answer_key_path, answer_key_section) on table public.prior_exams to authenticated;
grant update (banca_id, year, organization, role, official_url, answer_key_path, answer_key_section, status)
  on table public.prior_exams to authenticated;
grant all on table public.prior_exams to service_role;

create policy "prior_exams: published and visible, own or as admin" on public.prior_exams for select to authenticated
  using (
    uploaded_by = (select auth.uid())
    or (select public.is_admin())
    or (
      status = 'published' and not hidden
      and not exists (select 1 from public.bancas b where b.id = banca_id and b.originals_hidden)
    )
  );

create policy "prior_exams: upload for review" on public.prior_exams for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and status = 'review');

-- The uploader edits while checking the extraction and publishes once; after that, only admins.
create policy "prior_exams: uploader while in review, admin always" on public.prior_exams for update to authenticated
  using ((uploaded_by = (select auth.uid()) and status = 'review') or (select public.is_admin()))
  with check (uploaded_by = (select auth.uid()) or (select public.is_admin()));

create policy "prior_exams: uploader discards while in review, admin always" on public.prior_exams
  for delete to authenticated
  using ((uploaded_by = (select auth.uid()) and status = 'review') or (select public.is_admin()));

-- Can the caller change the questions of this exam? (its uploader while in review, or an admin)
create or replace function public.can_edit_prior_exam(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.prior_exams e
    where e.id = target
      and ((e.uploaded_by = (select auth.uid()) and e.status = 'review') or public.is_admin())
  );
$$;

revoke all on function public.can_edit_prior_exam(uuid) from public, anon;
grant execute on function public.can_edit_prior_exam(uuid) to authenticated, service_role;

-- Base texts (texto-base) shared by several items ------------------------------------------------

create table public.question_contexts (
  id uuid primary key default gen_random_uuid(),
  prior_exam_id uuid not null references public.prior_exams (id) on delete cascade,
  position integer not null default 0,
  text text not null check (char_length(text) between 1 and 30000),
  page smallint,
  region jsonb,
  has_figure boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index question_contexts_exam_idx on public.question_contexts (prior_exam_id, position);
alter table public.question_contexts enable row level security;
create trigger question_contexts_set_updated_at before update on public.question_contexts
  for each row execute function public.set_updated_at();

revoke all on table public.question_contexts from anon, authenticated;
grant select, insert, delete on table public.question_contexts to authenticated;
grant update (text, has_figure) on table public.question_contexts to authenticated;
grant all on table public.question_contexts to service_role;

create policy "question_contexts: read with the exam" on public.question_contexts for select to authenticated
  using (exists (select 1 from public.prior_exams e where e.id = prior_exam_id));
create policy "question_contexts: insert while editable" on public.question_contexts for insert to authenticated
  with check ((select public.can_edit_prior_exam(prior_exam_id)));
create policy "question_contexts: update while editable" on public.question_contexts for update to authenticated
  using ((select public.can_edit_prior_exam(prior_exam_id)))
  with check ((select public.can_edit_prior_exam(prior_exam_id)));
create policy "question_contexts: delete while editable" on public.question_contexts for delete to authenticated
  using ((select public.can_edit_prior_exam(prior_exam_id)));

-- Questions ------------------------------------------------------------------------------------

create type public.question_origin as enum ('original', 'ai', 'manual');
create type public.question_status as enum ('valid', 'annulled', 'outdated');

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  origin public.question_origin not null,
  -- Set only for questions typed in by hand: private to this person.
  owner_id uuid references auth.users (id) on delete cascade,
  prior_exam_id uuid references public.prior_exams (id) on delete cascade,
  context_id uuid references public.question_contexts (id) on delete set null,
  number smallint check (number between 1 and 999),
  format public.question_format not null,
  statement text not null check (char_length(trim(statement)) between 1 and 20000),
  options jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) <= 5),
  -- Official answer: A–E, or C/E (certo/errado). Readable only after answering (see question_answer_key).
  answer text check (answer is null or answer in ('A', 'B', 'C', 'D', 'E')),
  status public.question_status not null default 'valid',
  status_note text check (status_note is null or char_length(status_note) <= 500),
  subject_id uuid references public.subjects (id) on delete set null,
  subject_topic_id uuid references public.subject_topics (id) on delete set null,
  difficulty smallint check (difficulty between 1 and 3),
  explanation text check (explanation is null or char_length(explanation) <= 20000),
  page smallint,
  region jsonb,
  has_figure boolean not null default false,
  flags text[] not null default '{}',
  hidden boolean not null default false,
  proposed_at timestamptz,
  search tsvector generated always as (to_tsvector('portuguese', statement)) stored,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((origin = 'original') = (prior_exam_id is not null)),
  check ((origin = 'manual') = (owner_id is not null)),
  check (format = 'multiple_choice' or answer is null or answer in ('C', 'E'))
);

comment on column public.questions.region is 'Part of the booklet page to show next to the text: {page,x0,x1,top,bottom} in PDF units';
create unique index questions_exam_number_key on public.questions (prior_exam_id, number) where prior_exam_id is not null;
create index questions_owner_idx on public.questions (owner_id) where owner_id is not null;
create index questions_subject_idx on public.questions (subject_id, subject_topic_id);
create index questions_context_idx on public.questions (context_id);
create index questions_search_idx on public.questions using gin (search);

alter table public.questions enable row level security;
create trigger questions_set_updated_at before update on public.questions
  for each row execute function public.set_updated_at();

revoke all on table public.questions from anon, authenticated;
-- No select on answer and explanation: the gabarito comes from question_answer_key after answering.
grant select (id, origin, owner_id, prior_exam_id, context_id, number, format, statement, options, status, status_note,
  subject_id, subject_topic_id, difficulty, page, region, has_figure, flags, hidden, proposed_at, search, created_by,
  created_at, updated_at) on table public.questions to authenticated;
grant insert (origin, owner_id, prior_exam_id, context_id, number, format, statement, options, answer, status,
  status_note, subject_id, subject_topic_id, difficulty, explanation, page, region, has_figure, flags)
  on table public.questions to authenticated;
grant update (context_id, statement, options, answer, status, status_note, subject_id, subject_topic_id, difficulty,
  explanation, has_figure, flags, proposed_at) on table public.questions to authenticated;
grant delete on table public.questions to authenticated;
grant all on table public.questions to service_role;

create policy "questions: own, bank or as admin" on public.questions for select to authenticated
  using (
    owner_id = (select auth.uid())
    or (select public.is_admin())
    or (
      owner_id is null and not hidden
      and (origin = 'ai' or exists (select 1 from public.prior_exams e where e.id = prior_exam_id))
    )
  );

create policy "questions: own by hand, or from an exam being checked" on public.questions for insert to authenticated
  with check (
    (origin = 'manual' and owner_id = (select auth.uid()))
    or (origin = 'original' and owner_id is null and (select public.can_edit_prior_exam(prior_exam_id)))
  );

create policy "questions: update own by hand, exam being checked, admin" on public.questions for update to authenticated
  using (
    owner_id = (select auth.uid())
    or (origin = 'original' and (select public.can_edit_prior_exam(prior_exam_id)))
    or (select public.is_admin())
  )
  with check (
    owner_id = (select auth.uid())
    or (origin = 'original' and (select public.can_edit_prior_exam(prior_exam_id)))
    or (select public.is_admin())
  );

create policy "questions: delete own by hand, exam being checked, admin" on public.questions for delete to authenticated
  using (
    owner_id = (select auth.uid())
    or (origin = 'original' and (select public.can_edit_prior_exam(prior_exam_id)))
    or (select public.is_admin())
  );

-- Anonymous numbers per question, kept by triggers (part 2): how many answered first time, how many got it right,
-- how many marked it difficult. Never who.
create table public.question_stats (
  question_id uuid primary key references public.questions (id) on delete cascade,
  first_answers integer not null default 0,
  first_correct integer not null default 0,
  difficult integer not null default 0
);

alter table public.question_stats enable row level security;
revoke all on table public.question_stats from anon, authenticated;
grant select on table public.question_stats to authenticated;
grant all on table public.question_stats to service_role;
create policy "question_stats: with the question" on public.question_stats for select to authenticated
  using (exists (select 1 from public.questions q where q.id = question_id));

-- Storage: exam booklets and answer keys ------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('provas', 'provas', false, 52428800, array['application/pdf'])
on conflict (id) do nothing;

create policy "provas bucket: uploader or readers of the exam" on storage.objects for select to authenticated
  using (
    bucket_id = 'provas'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1 from public.prior_exams e
        where e.booklet_path = objects.name or e.answer_key_path = objects.name
      )
    )
  );
create policy "provas bucket: uploads into own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'provas' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "provas bucket: uploader deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'provas' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Abandoned uploads: also files in provas that no exam points at.
create or replace function public.orphan_uploads(min_age interval default interval '24 hours', max_rows integer default 1000)
returns table (bucket_id text, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.bucket_id, o.name
  from storage.objects o
  where o.bucket_id in ('materials', 'editais', 'provas')
    and o.created_at < now() - min_age
    and not exists (select 1 from public.materials m where m.file_path = o.name and o.bucket_id = 'materials')
    and not exists (select 1 from public.exams e where e.edital_path = o.name and o.bucket_id = 'editais')
    and not exists (
      select 1 from public.prior_exams p
      where (p.booklet_path = o.name or p.answer_key_path = o.name) and o.bucket_id = 'provas'
    )
  order by o.created_at
  limit max_rows;
$$;

revoke all on function public.orphan_uploads(interval, integer) from public, anon, authenticated;
grant execute on function public.orphan_uploads(interval, integer) to service_role;
