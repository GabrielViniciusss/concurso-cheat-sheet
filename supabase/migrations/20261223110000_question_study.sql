-- Stage 4, part 2: what each person does with the bank. Answers, marks, lists, saved filters and reports are
-- private; what others see is anonymous (question_stats) or opt-out (the ranking).

-- Lists -----------------------------------------------------------------------------------------

create table public.question_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  user_exam_id uuid,
  name text not null check (char_length(trim(name)) between 1 and 120),
  -- The bank filter the list came from, to show and to rebuild it.
  source jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (user_exam_id, user_id) references public.user_exams (id, user_id) on delete set null (user_exam_id)
);

create index question_lists_user_idx on public.question_lists (user_id, created_at desc);
create index question_lists_exam_idx on public.question_lists (user_exam_id);
alter table public.question_lists enable row level security;
create trigger question_lists_set_updated_at before update on public.question_lists
  for each row execute function public.set_updated_at();

revoke all on table public.question_lists from anon, authenticated;
grant select, delete on table public.question_lists to authenticated;
grant insert (user_exam_id, name, source) on table public.question_lists to authenticated;
grant update (user_exam_id, name) on table public.question_lists to authenticated;
grant all on table public.question_lists to service_role;
create policy "question_lists: owner reads" on public.question_lists for select to authenticated
  using (user_id = (select auth.uid()));
create policy "question_lists: owner inserts" on public.question_lists for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "question_lists: owner updates" on public.question_lists for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "question_lists: owner deletes" on public.question_lists for delete to authenticated
  using (user_id = (select auth.uid()));

create table public.question_list_items (
  list_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  position integer not null default 0,
  primary key (list_id, question_id),
  foreign key (list_id, user_id) references public.question_lists (id, user_id) on delete cascade
);

create index question_list_items_order_idx on public.question_list_items (list_id, position);
alter table public.question_list_items enable row level security;
revoke all on table public.question_list_items from anon, authenticated;
grant select, delete on table public.question_list_items to authenticated;
grant insert (list_id, question_id, position) on table public.question_list_items to authenticated;
grant update (position) on table public.question_list_items to authenticated;
grant all on table public.question_list_items to service_role;
create policy "question_list_items: owner reads" on public.question_list_items for select to authenticated
  using (user_id = (select auth.uid()));
-- Only questions the person can see go into a list.
create policy "question_list_items: owner adds readable questions" on public.question_list_items
  for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.questions q where q.id = question_id));
create policy "question_list_items: owner updates" on public.question_list_items for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "question_list_items: owner deletes" on public.question_list_items for delete to authenticated
  using (user_id = (select auth.uid()));

-- Answers -----------------------------------------------------------------------------------------

create table public.question_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  list_id uuid,
  choice text not null check (choice in ('A', 'B', 'C', 'D', 'E')),
  -- Set by the trigger from the official answer; null when the question is annulled.
  correct boolean,
  -- The person's first answer to this question, ever: the only one that counts for the ranking.
  first_attempt boolean not null default false,
  -- "Zerar a lista" clears the list's progress without erasing history.
  cleared_at timestamptz,
  answered_at timestamptz not null default now(),
  foreign key (list_id, user_id) references public.question_lists (id, user_id) on delete set null (list_id)
);

create unique index question_answers_first_key on public.question_answers (user_id, question_id) where first_attempt;
create index question_answers_user_question_idx on public.question_answers (user_id, question_id, answered_at desc);
create index question_answers_list_idx on public.question_answers (list_id) where list_id is not null;
create index question_answers_first_time_idx on public.question_answers (answered_at) where first_attempt;

alter table public.question_answers enable row level security;
revoke all on table public.question_answers from anon, authenticated;
grant select on table public.question_answers to authenticated;
grant insert (question_id, list_id, choice) on table public.question_answers to authenticated;
grant update (cleared_at) on table public.question_answers to authenticated;
grant all on table public.question_answers to service_role;
create policy "question_answers: owner reads" on public.question_answers for select to authenticated
  using (user_id = (select auth.uid()));
create policy "question_answers: owner answers readable questions" on public.question_answers
  for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.questions q where q.id = question_id));
create policy "question_answers: owner clears" on public.question_answers for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Grades the answer against the official one (which the person cannot read before answering).
create or replace function public.grade_answer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  q record;
begin
  select answer, status, format into q from public.questions where id = new.question_id;
  if q.format = 'true_false' and new.choice not in ('C', 'E') then
    raise exception 'Certo/errado aceita só C ou E' using errcode = '22023';
  end if;
  new.correct := case when q.status = 'annulled' or q.answer is null then null else new.choice = q.answer end;
  new.first_attempt := not exists (
    select 1 from public.question_answers a where a.user_id = new.user_id and a.question_id = new.question_id
  );
  new.answered_at := now();
  new.cleared_at := null;
  return new;
end;
$$;

revoke all on function public.grade_answer() from public, anon, authenticated;
create trigger question_answers_grade before insert on public.question_answers
  for each row execute function public.grade_answer();

-- The official answer and explanation, once the caller has answered (or for their own questions, an exam they are
-- checking, or as admin).
create or replace function public.question_answer_key(question_ids uuid[])
returns table (question_id uuid, answer text, explanation text)
language sql
stable
security definer
set search_path = ''
as $$
  select q.id, q.answer, q.explanation
  from public.questions q
  where q.id = any (question_ids)
    and (select auth.uid()) is not null
    and (
      exists (select 1 from public.question_answers a where a.question_id = q.id and a.user_id = (select auth.uid()))
      or q.owner_id = (select auth.uid())
      or (q.prior_exam_id is not null and public.can_edit_prior_exam(q.prior_exam_id))
      or public.is_admin()
    );
$$;

revoke all on function public.question_answer_key(uuid[]) from public, anon;
grant execute on function public.question_answer_key(uuid[]) to authenticated, service_role;

-- Marks: difícil, revisar, favorita and a note --------------------------------------------------

create table public.question_marks (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  difficult boolean not null default false,
  review boolean not null default false,
  favorite boolean not null default false,
  note text check (note is null or char_length(note) <= 4000),
  updated_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

create index question_marks_question_idx on public.question_marks (question_id);
alter table public.question_marks enable row level security;
create trigger question_marks_set_updated_at before update on public.question_marks
  for each row execute function public.set_updated_at();

revoke all on table public.question_marks from anon, authenticated;
grant select, delete on table public.question_marks to authenticated;
grant insert (question_id, difficult, review, favorite, note) on table public.question_marks to authenticated;
grant update (difficult, review, favorite, note) on table public.question_marks to authenticated;
grant all on table public.question_marks to service_role;
create policy "question_marks: owner reads" on public.question_marks for select to authenticated
  using (user_id = (select auth.uid()));
create policy "question_marks: owner marks readable questions" on public.question_marks for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.questions q where q.id = question_id));
create policy "question_marks: owner updates" on public.question_marks for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "question_marks: owner deletes" on public.question_marks for delete to authenticated
  using (user_id = (select auth.uid()));

-- Anonymous counters ---------------------------------------------------------------------------

create or replace function public.count_first_answer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.first_attempt and new.correct is not null then
    insert into public.question_stats as s (question_id, first_answers, first_correct)
    values (new.question_id, 1, case when new.correct then 1 else 0 end)
    on conflict (question_id) do update
      set first_answers = s.first_answers + 1,
          first_correct = s.first_correct + case when new.correct then 1 else 0 end;
  end if;
  return null;
end;
$$;

create or replace function public.count_difficult_mark()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  delta integer := 0;
  target uuid := coalesce(new.question_id, old.question_id);
begin
  if tg_op = 'INSERT' then
    delta := case when new.difficult then 1 else 0 end;
  elsif tg_op = 'DELETE' then
    delta := case when old.difficult then -1 else 0 end;
  else
    delta := (case when new.difficult then 1 else 0 end) - (case when old.difficult then 1 else 0 end);
  end if;
  if delta <> 0 then
    insert into public.question_stats as s (question_id, difficult)
    values (target, greatest(delta, 0))
    on conflict (question_id) do update set difficult = greatest(s.difficult + delta, 0);
  end if;
  return null;
end;
$$;

revoke all on function public.count_first_answer() from public, anon, authenticated;
revoke all on function public.count_difficult_mark() from public, anon, authenticated;
create trigger question_answers_count after insert on public.question_answers
  for each row execute function public.count_first_answer();
create trigger question_marks_count after insert or update of difficult or delete on public.question_marks
  for each row execute function public.count_difficult_mark();

-- Saved filters ----------------------------------------------------------------------------------

create table public.saved_filters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  user_exam_id uuid,
  name text not null check (char_length(trim(name)) between 1 and 120),
  filter jsonb not null check (jsonb_typeof(filter) = 'object'),
  created_at timestamptz not null default now(),
  foreign key (user_exam_id, user_id) references public.user_exams (id, user_id) on delete cascade
);

create index saved_filters_user_idx on public.saved_filters (user_id, created_at desc);
alter table public.saved_filters enable row level security;
revoke all on table public.saved_filters from anon, authenticated;
grant select, delete on table public.saved_filters to authenticated;
grant insert (user_exam_id, name, filter) on table public.saved_filters to authenticated;
grant all on table public.saved_filters to service_role;
create policy "saved_filters: owner reads" on public.saved_filters for select to authenticated
  using (user_id = (select auth.uid()));
create policy "saved_filters: owner inserts" on public.saved_filters for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "saved_filters: owner deletes" on public.saved_filters for delete to authenticated
  using (user_id = (select auth.uid()));

-- Reports: a bad question leaves the reporter's numbers and goes to admin review -------------------

create table public.question_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  reason text not null check (char_length(trim(reason)) between 3 and 1000),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, question_id)
);

create index question_reports_open_idx on public.question_reports (created_at) where resolved_at is null;
alter table public.question_reports enable row level security;
revoke all on table public.question_reports from anon, authenticated;
grant select, delete on table public.question_reports to authenticated;
grant insert (question_id, reason) on table public.question_reports to authenticated;
grant update (resolved_at) on table public.question_reports to authenticated;
grant all on table public.question_reports to service_role;
create policy "question_reports: reporter or admin reads" on public.question_reports for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "question_reports: report readable questions" on public.question_reports for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.questions q where q.id = question_id));
create policy "question_reports: admin resolves" on public.question_reports for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "question_reports: reporter withdraws" on public.question_reports for delete to authenticated
  using (user_id = (select auth.uid()));

-- Schedule blocks can carry a list ("Resolver 10 questões") -----------------------------------------

alter table public.schedule_blocks add column list_id uuid;
alter table public.schedule_blocks
  add constraint schedule_blocks_list_fkey foreign key (list_id, user_id)
  references public.question_lists (id, user_id) on delete set null (list_id);
create index schedule_blocks_list_idx on public.schedule_blocks (list_id) where list_id is not null;
grant insert (list_id), update (list_id) on table public.schedule_blocks to authenticated;

-- Ranking ----------------------------------------------------------------------------------------

alter table public.profiles add column ranking_opt_out boolean not null default false;
grant update (ranking_opt_out) on table public.profiles to authenticated;

-- Seasons last two months (Jan–Feb, Mar–Apr, …) in Brasília time; everything starts over at the next one.
create or replace function public.ranking_season(moment timestamptz default now())
returns table (starts_at timestamptz, ends_at timestamptz)
language sql
stable
set search_path = ''
as $$
  with local as (select (moment at time zone 'America/Sao_Paulo') as t)
  select
    (make_date(extract(year from t)::int, ((extract(month from t)::int - 1) / 2) * 2 + 1, 1)::timestamp
      at time zone 'America/Sao_Paulo'),
    ((make_date(extract(year from t)::int, ((extract(month from t)::int - 1) / 2) * 2 + 1, 1) + interval '2 months')
      at time zone 'America/Sao_Paulo')
  from local;
$$;

grant execute on function public.ranking_season(timestamptz) to authenticated, service_role;

-- Two general rankings over first attempts in the season: by accuracy (with a minimum of answers, so one lucky
-- answer is not 100%) and by how many questions were solved. People who opted out are left out; the caller always
-- gets their own row (is_me) to show their place. Reported questions leave the reporter's numbers.
create or replace function public.ranking(kind text, max_rows integer default 50, min_answers integer default 20)
returns table (
  place bigint,
  display_name text,
  answered bigint,
  correct bigint,
  accuracy numeric,
  is_me boolean,
  listed boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with season as (select * from public.ranking_season()),
  totals as (
    select a.user_id, count(*) as answered, count(*) filter (where a.correct) as correct
    from public.question_answers a, season s
    where a.first_attempt
      and a.correct is not null
      and a.answered_at >= s.starts_at and a.answered_at < s.ends_at
      and not exists (
        select 1 from public.question_reports r where r.user_id = a.user_id and r.question_id = a.question_id
      )
    group by a.user_id
  ),
  eligible as (
    select t.*, p.display_name, not p.ranking_opt_out as listed,
      round(t.correct::numeric * 100 / nullif(t.answered, 0), 1) as accuracy
    from totals t
    join public.profiles p on p.id = t.user_id
    where kind = 'answered' or t.answered >= min_answers
  ),
  ranked as (
    select e.*,
      rank() over (
        order by
          case when kind = 'accuracy' then e.accuracy else e.answered end desc,
          case when kind = 'accuracy' then e.answered else e.accuracy end desc
      ) as place
    from eligible e
    where e.listed
  )
  select r.place, r.display_name, r.answered, r.correct, r.accuracy,
    r.user_id = (select auth.uid()), true
  from ranked r
  where (select auth.uid()) is not null and kind in ('accuracy', 'answered')
    and (r.place <= max_rows or r.user_id = (select auth.uid()))
  union all
  select null, e.display_name, e.answered, e.correct, e.accuracy, true, false
  from eligible e
  where e.user_id = (select auth.uid()) and not e.listed and kind in ('accuracy', 'answered')
  order by 1 nulls last;
$$;

revoke all on function public.ranking(text, integer, integer) from public, anon;
grant execute on function public.ranking(text, integer, integer) to authenticated, service_role;
