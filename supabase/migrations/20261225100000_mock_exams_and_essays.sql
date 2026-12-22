-- Stage 6: simulados (spec §4.6) and discursiva (spec §4.7). Everything here is private to its owner.

-- Simulados ---------------------------------------------------------------------------------------

-- kind: 'bank' (questions picked from the bank by the concurso's rules), 'prior' (a prior exam's questions in
-- order), 'sheet' (answer sheet beside a PDF: a prior exam's booklet, or the person's own PDF and typed key).
create table public.mock_exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  user_exam_id uuid not null,
  kind text not null check (kind in ('bank', 'prior', 'sheet')),
  title text not null check (char_length(trim(title)) between 1 and 200),
  prior_exam_id uuid references public.prior_exams (id) on delete set null,
  -- Own PDF in the simulados bucket (sheet mode without a prior exam): <owner id>/<file>.pdf
  sheet_path text check (sheet_path is null or char_length(sheet_path) <= 300),
  sheet_format public.question_format,
  -- Official key typed by the person, by position: A–E, C/E, or X for annulled; '' when unknown.
  sheet_key text[] check (sheet_key is null or cardinality(sheet_key) <= 500),
  -- { blocks: [{ name, weight, penalty, minScore, format }], minTotal } — read by the score (src/lib/mocks/score.ts).
  rules jsonb not null default '{}'::jsonb,
  -- Null: no timer.
  duration_minutes integer check (duration_minutes is null or duration_minutes between 1 and 1440),
  started_at timestamptz,
  deadline_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (user_exam_id, user_id) references public.user_exams (id, user_id) on delete cascade
);

create index mock_exams_user_exam_idx on public.mock_exams (user_exam_id, created_at desc);
create index mock_exams_prior_exam_idx on public.mock_exams (prior_exam_id) where prior_exam_id is not null;
create index mock_exams_sheet_path_idx on public.mock_exams (sheet_path) where sheet_path is not null;

alter table public.mock_exams enable row level security;
create trigger mock_exams_set_updated_at before update on public.mock_exams
  for each row execute function public.set_updated_at();

revoke all on table public.mock_exams from anon, authenticated;
grant select, delete on table public.mock_exams to authenticated;
grant insert (user_exam_id, kind, title, prior_exam_id, sheet_path, sheet_format, sheet_key, rules, duration_minutes)
  on table public.mock_exams to authenticated;
grant update (title, sheet_key) on table public.mock_exams to authenticated;
grant all on table public.mock_exams to service_role;

create policy "mock_exams: owner reads" on public.mock_exams for select to authenticated
  using (user_id = (select auth.uid()));
create policy "mock_exams: owner creates" on public.mock_exams for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (prior_exam_id is null or exists (select 1 from public.prior_exams p where p.id = prior_exam_id))
    and (sheet_path is null or (storage.foldername(sheet_path))[1] = (select auth.uid())::text)
  );
create policy "mock_exams: owner updates" on public.mock_exams for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "mock_exams: owner deletes" on public.mock_exams for delete to authenticated
  using (user_id = (select auth.uid()));

-- One row per question (or per answer-sheet number). choice and marked change while the exam is open; the rest is
-- written at creation, and answer/correct/annulled only by the grading below.
create table public.mock_exam_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mock_exam_id uuid not null,
  position smallint not null check (position between 1 and 500),
  block smallint not null default 0 check (block between 0 and 29),
  question_id uuid references public.questions (id) on delete set null,
  choice text check (choice in ('A', 'B', 'C', 'D', 'E')),
  marked boolean not null default false,
  answer text check (answer in ('A', 'B', 'C', 'D', 'E')),
  annulled boolean not null default false,
  correct boolean,
  answered_at timestamptz,
  unique (mock_exam_id, position),
  foreign key (mock_exam_id, user_id) references public.mock_exams (id, user_id) on delete cascade
);

create index mock_exam_items_question_idx on public.mock_exam_items (question_id) where question_id is not null;

alter table public.mock_exam_items enable row level security;

-- Open = started, not finished, and within the deadline (30 s of grace for the last click in flight).
create or replace function public.mock_exam_open(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.mock_exams m
    where m.id = target
      and m.user_id = (select auth.uid())
      and m.started_at is not null
      and m.finished_at is null
      and (m.deadline_at is null or now() <= m.deadline_at + interval '30 seconds')
  );
$$;

revoke all on function public.mock_exam_open(uuid) from public, anon;
grant execute on function public.mock_exam_open(uuid) to authenticated, service_role;

revoke all on table public.mock_exam_items from anon, authenticated;
grant select on table public.mock_exam_items to authenticated;
grant insert (mock_exam_id, position, block, question_id) on table public.mock_exam_items to authenticated;
grant update (choice, marked) on table public.mock_exam_items to authenticated;
grant all on table public.mock_exam_items to service_role;

create policy "mock_exam_items: owner reads" on public.mock_exam_items for select to authenticated
  using (user_id = (select auth.uid()));
create policy "mock_exam_items: owner adds readable questions before starting" on public.mock_exam_items
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.mock_exams m where m.id = mock_exam_id and m.started_at is null)
    and (question_id is null or exists (select 1 from public.questions q where q.id = question_id))
  );
create policy "mock_exam_items: owner answers while open" on public.mock_exam_items for update to authenticated
  using (user_id = (select auth.uid()) and public.mock_exam_open(mock_exam_id))
  with check (user_id = (select auth.uid()));

create or replace function public.mock_exam_item_answered_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.choice is distinct from old.choice then
    new.answered_at := case when new.choice is null then null else now() end;
  end if;
  return new;
end;
$$;

create trigger mock_exam_items_answered_at before update of choice on public.mock_exam_items
  for each row execute function public.mock_exam_item_answered_at();

-- Fills answer/annulled/correct from the official source: the bank question, the prior exam's question with that
-- number (answer sheet), or the typed key. Internal: called by finish and when a typed key changes.
create or replace function public.grade_mock_exam_items(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m record;
begin
  select id, kind, prior_exam_id, sheet_key into m from public.mock_exams where id = target;
  if m.id is null then
    return;
  end if;

  with official as (
    select
      i.id,
      case
        when i.question_id is not null then q.answer
        when m.prior_exam_id is not null then pq.answer
        else nullif(upper(trim(m.sheet_key[i.position])), '')
      end as raw_answer,
      case
        when i.question_id is not null then q.status = 'annulled'
        when m.prior_exam_id is not null then coalesce(pq.status = 'annulled', false)
        else upper(trim(coalesce(m.sheet_key[i.position], ''))) = 'X'
      end as is_annulled
    from public.mock_exam_items i
    left join public.questions q on q.id = i.question_id
    left join lateral (
      select q2.answer, q2.status from public.questions q2
      where q2.prior_exam_id = m.prior_exam_id and q2.number = i.position
      order by q2.created_at
      limit 1
    ) pq on i.question_id is null and m.prior_exam_id is not null
    where i.mock_exam_id = target
  )
  update public.mock_exam_items i
  set
    annulled = o.is_annulled,
    answer = case when o.is_annulled or o.raw_answer not in ('A', 'B', 'C', 'D', 'E') then null else o.raw_answer end,
    correct = case
      when o.is_annulled or i.choice is null or o.raw_answer is null or o.raw_answer not in ('A', 'B', 'C', 'D', 'E') then null
      else i.choice = o.raw_answer
    end
  from official o
  where o.id = i.id;
end;
$$;

revoke all on function public.grade_mock_exam_items(uuid) from public, anon, authenticated;
grant execute on function public.grade_mock_exam_items(uuid) to service_role;

-- Starting fixes the deadline: the timer keeps running if the page closes.
create or replace function public.start_mock_exam(target uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  m record;
  deadline timestamptz;
begin
  select id, user_id, started_at, deadline_at, duration_minutes into m
  from public.mock_exams where id = target for update;
  if m.id is null or m.user_id is distinct from (select auth.uid()) then
    raise exception 'Simulado não encontrado' using errcode = '42501';
  end if;
  if m.started_at is not null then
    return m.deadline_at;
  end if;
  update public.mock_exams
  set started_at = now(),
      deadline_at = case when duration_minutes is null then null else now() + make_interval(mins => duration_minutes) end
  where id = target
  returning deadline_at into deadline;
  return deadline;
end;
$$;

revoke all on function public.start_mock_exam(uuid) from public, anon;
grant execute on function public.start_mock_exam(uuid) to authenticated, service_role;

-- Finishing grades the items and records the bank answers (graded by grade_answer, first attempts count for the
-- ranking). The key becomes readable only now, through the bank's own rule (question_answer_key after answering).
create or replace function public.finish_mock_exam(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m record;
begin
  select id, user_id, started_at, finished_at into m from public.mock_exams where id = target for update;
  if m.id is null or m.user_id is distinct from (select auth.uid()) then
    raise exception 'Simulado não encontrado' using errcode = '42501';
  end if;
  if m.finished_at is not null then
    return;
  end if;
  update public.mock_exams
  set finished_at = now(), started_at = coalesce(started_at, now())
  where id = target;

  perform public.grade_mock_exam_items(target);

  insert into public.question_answers (user_id, question_id, choice)
  select m.user_id, i.question_id, i.choice
  from public.mock_exam_items i
  join public.questions q on q.id = i.question_id
  where i.mock_exam_id = target
    and i.choice is not null
    and (q.format = 'multiple_choice' or i.choice in ('C', 'E'))
  order by i.position;
end;
$$;

revoke all on function public.finish_mock_exam(uuid) from public, anon;
grant execute on function public.finish_mock_exam(uuid) to authenticated, service_role;

-- A typed key changed after finishing: grade again.
create or replace function public.mock_exam_regrade()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.finished_at is not null and new.sheet_key is distinct from old.sheet_key then
    perform public.grade_mock_exam_items(new.id);
  end if;
  return new;
end;
$$;

revoke all on function public.mock_exam_regrade() from public, anon, authenticated;
create trigger mock_exams_regrade after update of sheet_key on public.mock_exams
  for each row execute function public.mock_exam_regrade();

-- PDFs for the answer-sheet mode (a scanned booklet the bank could not read). Private to the owner.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('simulados', 'simulados', false, 52428800, array['application/pdf'])
on conflict (id) do nothing;

create policy "simulados bucket: owner reads" on storage.objects for select to authenticated
  using (bucket_id = 'simulados' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "simulados bucket: owner uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'simulados' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "simulados bucket: owner deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'simulados' and (storage.foldername(name))[1] = (select auth.uid())::text);

create or replace function public.orphan_uploads(min_age interval default interval '24 hours', max_rows integer default 1000)
returns table (bucket_id text, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.bucket_id, o.name
  from storage.objects o
  where o.bucket_id in ('materials', 'editais', 'provas', 'simulados')
    and o.created_at < now() - min_age
    and not exists (select 1 from public.materials m where m.file_path = o.name and o.bucket_id = 'materials')
    and not exists (select 1 from public.exams e where e.edital_path = o.name and o.bucket_id = 'editais')
    and not exists (
      select 1 from public.ai_jobs j
      where j.state ->> 'path' = o.name and o.bucket_id = 'editais' and j.updated_at > now() - interval '7 days'
    )
    and not exists (
      select 1 from public.prior_exams p
      where (p.booklet_path = o.name or p.answer_key_path = o.name) and o.bucket_id = 'provas'
    )
    and not exists (select 1 from public.mock_exams s where s.sheet_path = o.name and o.bucket_id = 'simulados')
  order by o.created_at
  limit max_rows;
$$;

revoke all on function public.orphan_uploads(interval, integer) from public, anon, authenticated;
grant execute on function public.orphan_uploads(interval, integer) to service_role;

-- Discursiva --------------------------------------------------------------------------------------

-- A theme in the edital's format, written by the person or by the AI on their request.
create table public.essay_prompts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  user_exam_id uuid not null,
  origin text not null default 'user' check (origin in ('user', 'ai')),
  title text not null check (char_length(trim(title)) between 1 and 200),
  -- The command and any base texts, in Markdown.
  statement text not null check (char_length(statement) between 1 and 20000),
  min_lines integer check (min_lines is null or min_lines between 1 and 200),
  max_lines integer check (max_lines is null or max_lines between 1 and 200),
  max_score numeric check (max_score is null or max_score between 0 and 1000),
  -- Espelho: [{ criterio, pontos, descricao }]. Null until written or generated.
  rubric jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (user_exam_id, user_id) references public.user_exams (id, user_id) on delete cascade
);

create index essay_prompts_user_exam_idx on public.essay_prompts (user_exam_id, created_at desc);

alter table public.essay_prompts enable row level security;
create trigger essay_prompts_set_updated_at before update on public.essay_prompts
  for each row execute function public.set_updated_at();

revoke all on table public.essay_prompts from anon, authenticated;
grant select, delete on table public.essay_prompts to authenticated;
grant insert (user_exam_id, origin, title, statement, min_lines, max_lines, max_score, rubric)
  on table public.essay_prompts to authenticated;
grant update (title, statement, min_lines, max_lines, max_score, rubric) on table public.essay_prompts to authenticated;
grant all on table public.essay_prompts to service_role;

create policy "essay_prompts: owner reads" on public.essay_prompts for select to authenticated
  using (user_id = (select auth.uid()));
create policy "essay_prompts: owner creates" on public.essay_prompts for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "essay_prompts: owner updates" on public.essay_prompts for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "essay_prompts: owner deletes" on public.essay_prompts for delete to authenticated
  using (user_id = (select auth.uid()));

-- One try at a theme. The text is editable until submitted; the AI correction is written by the server.
create table public.essay_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  prompt_id uuid not null,
  text text not null default '' check (char_length(text) <= 30000),
  -- Optional time limit chosen when starting; the timer counts from started_at.
  limit_minutes integer check (limit_minutes is null or limit_minutes between 1 and 600),
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  -- { total, max, criterios: [{ criterio, nota, max, comentario }], melhorar: [{ trecho, sugestao }], resumo }
  correction jsonb,
  corrected_at timestamptz,
  rewrite text check (rewrite is null or char_length(rewrite) <= 30000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (prompt_id, user_id) references public.essay_prompts (id, user_id) on delete cascade
);

create index essay_attempts_prompt_idx on public.essay_attempts (prompt_id, created_at desc);

alter table public.essay_attempts enable row level security;
create trigger essay_attempts_set_updated_at before update on public.essay_attempts
  for each row execute function public.set_updated_at();

revoke all on table public.essay_attempts from anon, authenticated;
grant select, delete on table public.essay_attempts to authenticated;
grant insert (prompt_id, limit_minutes) on table public.essay_attempts to authenticated;
grant update (text, submitted_at) on table public.essay_attempts to authenticated;
grant all on table public.essay_attempts to service_role;

create policy "essay_attempts: owner reads" on public.essay_attempts for select to authenticated
  using (user_id = (select auth.uid()));
create policy "essay_attempts: owner starts" on public.essay_attempts for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "essay_attempts: owner writes until submitted" on public.essay_attempts for update to authenticated
  using (user_id = (select auth.uid()) and submitted_at is null) with check (user_id = (select auth.uid()));
create policy "essay_attempts: owner deletes" on public.essay_attempts for delete to authenticated
  using (user_id = (select auth.uid()));
