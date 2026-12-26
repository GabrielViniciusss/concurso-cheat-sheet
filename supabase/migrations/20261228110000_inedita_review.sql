-- Inéditas (origin 'ai') enter the bank pending review (decision 0014). Until an admin approves one, only whoever
-- generated it (created_by) and admins see it; once approved, everyone does. A rejected one stays with its creator
-- only (their answers, lists and notes keep working), marked, out of the bank search, the ranking and the forum.
-- No inédita existed when this ran; any that do enter the queue.

alter table public.questions
  add column review_status text check (review_status in ('pending', 'approved', 'rejected')),
  add column reviewed_at timestamptz,
  add column reviewed_by uuid references auth.users (id) on delete set null;

update public.questions set review_status = 'pending' where origin = 'ai' and review_status is null;

alter table public.questions
  add constraint questions_review_only_ai check ((origin = 'ai') = (review_status is not null));

comment on column public.questions.review_status is
  'Inéditas only: pending (creator and admins see it), approved (everyone), rejected (creator and admins). Set by review_ineditas';

create index questions_review_pending_idx on public.questions (created_at) where review_status = 'pending';

-- A new inédita always starts pending unless the server says otherwise.
create or replace function public.questions_review_default()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.origin = 'ai' and new.review_status is null then
    new.review_status := 'pending';
  end if;
  return new;
end;
$$;

create trigger questions_review_default before insert on public.questions
  for each row execute function public.questions_review_default();

-- Readable state for the badge; nobody but the review function writes it (no update grant).
grant select (review_status, reviewed_at) on table public.questions to authenticated;

drop policy "questions: own, bank or as admin" on public.questions;
create policy "questions: own, bank, own unreviewed inédita or as admin" on public.questions for select to authenticated
  using (
    owner_id = (select auth.uid())
    or (select public.is_admin())
    or (
      owner_id is null and not hidden
      and (
        (origin = 'ai' and (review_status = 'approved' or created_by = (select auth.uid())))
        or exists (select 1 from public.prior_exams e where e.id = questions.prior_exam_id)
      )
    )
  );

-- Approve or reject pending inéditas. Only admins; returns how many changed (already reviewed ones are skipped).
create or replace function public.review_ineditas(question_ids uuid[], approve boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed integer;
begin
  if not public.is_admin() then
    raise exception 'Só administradores revisam inéditas' using errcode = '42501';
  end if;
  update public.questions
  set review_status = case when approve then 'approved' else 'rejected' end,
      reviewed_at = now(),
      reviewed_by = (select auth.uid())
  where id = any (question_ids) and origin = 'ai' and review_status = 'pending';
  get diagnostics changed = row_count;
  return changed;
end;
$$;

revoke all on function public.review_ineditas(uuid[], boolean) from public, anon;
grant execute on function public.review_ineditas(uuid[], boolean) to authenticated, service_role;

-- Answer key: security definer, so it repeats the visibility rule for inéditas.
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
    and (q.origin <> 'ai' or q.review_status = 'approved' or q.created_by = (select auth.uid()) or public.is_admin())
    and (
      exists (select 1 from public.question_answers a where a.question_id = q.id and a.user_id = (select auth.uid()))
      or q.owner_id = (select auth.uid())
      or (q.prior_exam_id is not null and public.can_edit_prior_exam(q.prior_exam_id))
      or public.is_admin()
    );
$$;

-- Question forum: only questions of the shared bank, and an inédita only once approved.
drop policy "forum_posts: write when not blocked" on public.forum_posts;
create policy "forum_posts: write when not blocked" on public.forum_posts for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and not exists (select 1 from public.forum_blocks b where b.user_id = (select auth.uid()))
    and (
      (question_id is not null and exists (
        select 1 from public.questions q
        where q.id = forum_posts.question_id and q.owner_id is null
          and (q.origin <> 'ai' or q.review_status = 'approved')))
      or (exam_id is not null and exists (
        select 1 from public.exams e where e.id = forum_posts.exam_id and e.is_public))
    )
  );

-- Bank search (runs as the caller, so RLS already hides others' unreviewed inéditas): a rejected one leaves the bank,
-- also for its creator, who still reaches it from lists, the error notebook and the link.
create or replace function public.search_questions(f jsonb, page_size integer default 20, page_offset integer default 0)
returns table (id uuid, total bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select
      nullif(f ->> 'exam', '')::uuid as exam,
      nullif(f ->> 'banca', '')::uuid as banca,
      nullif(f ->> 'scope_banca', '')::uuid as scope_banca,
      nullif(f ->> 'year', '')::int as year,
      nullif(trim(f ->> 'organization'), '') as organization,
      nullif(trim(f ->> 'role'), '') as role,
      case when jsonb_typeof(f -> 'subjects') = 'array'
        then array(select jsonb_array_elements_text(f -> 'subjects'))::uuid[] end as subjects,
      nullif(f ->> 'topic', '')::uuid as topic,
      nullif(f ->> 'format', '')::public.question_format as format,
      nullif(f ->> 'difficulty', '')::int as difficulty,
      nullif(f ->> 'origin', '')::public.question_origin as origin,
      nullif(f ->> 'situation', '') as situation,
      nullif(trim(f ->> 'q'), '') as q,
      coalesce(
        case when jsonb_typeof(f -> 'statuses') = 'array'
          then array(select jsonb_array_elements_text(f -> 'statuses'))::public.question_status[] end,
        array['valid']::public.question_status[]
      ) as statuses,
      coalesce(f ->> 'owner' = 'mine', false) as mine
  ),
  latest as (
    select distinct on (a.question_id) a.question_id, a.correct
    from public.question_answers a
    where a.user_id = (select auth.uid())
    order by a.question_id, a.answered_at desc
  ),
  matched as (
    select q.id, e.year as exam_year, q.number, q.created_at
    from public.questions q
    cross join params p
    left join public.prior_exams e on e.id = q.prior_exam_id
    left join latest l on l.question_id = q.id
    left join public.question_marks m on m.question_id = q.id and m.user_id = (select auth.uid())
    where q.status = any (p.statuses)
      and (p.exam is null or q.prior_exam_id = p.exam)
      and (p.banca is null or coalesce(e.banca_id, q.banca_id) = p.banca)
      and (p.scope_banca is null or coalesce(e.banca_id, q.banca_id) = p.scope_banca
        or (q.prior_exam_id is null and q.banca_id is null))
      and (p.year is null or e.year = p.year)
      and (p.organization is null or public.fold_text(e.organization) like '%' || public.fold_text(p.organization) || '%')
      and (p.role is null or public.fold_text(e.role) like '%' || public.fold_text(p.role) || '%')
      and (p.subjects is null or q.subject_id = any (p.subjects))
      and (p.topic is null or q.subject_topic_id = p.topic)
      and (p.format is null or q.format = p.format)
      and (p.difficulty is null or q.difficulty = p.difficulty)
      and (p.origin is null or q.origin = p.origin)
      and (not p.mine or q.owner_id = (select auth.uid()))
      and q.review_status is distinct from 'rejected'
      and (p.q is null or q.search @@ websearch_to_tsquery('portuguese', p.q))
      and (
        p.situation is null
        or (p.situation = 'unanswered' and l.question_id is null)
        or (p.situation = 'right' and l.correct is true)
        or (p.situation = 'wrong' and l.correct is false)
        or (p.situation = 'difficult' and m.difficult)
        or (p.situation = 'review' and m.review)
        or (p.situation = 'favorite' and m.favorite)
        or (p.situation = 'doubt' and exists (
          select 1 from public.saved_doubts d where d.question_id = q.id and d.user_id = (select auth.uid())
        ))
      )
  )
  select m.id, count(*) over () as total
  from matched m
  order by m.exam_year desc nulls last, m.number nulls last, m.created_at desc, m.id
  limit greatest(least(page_size, 200), 1) offset greatest(page_offset, 0);
$$;

-- Ranking (security definer: sees every answer): an inédita counts only once approved, for everyone.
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
    from public.question_answers a
    join public.questions q on q.id = a.question_id
    cross join season s
    where a.first_attempt
      and a.correct is not null
      and q.status <> 'annulled'
      and (q.origin <> 'ai' or q.review_status = 'approved')
      and a.answered_at >= s.starts_at and a.answered_at < s.ends_at
      and not exists (
        select 1 from public.question_reports r where r.question_id = a.question_id and r.accepted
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
