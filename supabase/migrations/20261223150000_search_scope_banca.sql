-- The concurso tab narrows the bank to the concurso's banca ("scope_banca"), but the person's own questions and the
-- ones written for them have no exam: they stay in. An explicit "banca" filter still keeps only that banca's exams.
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
      and (p.banca is null or e.banca_id = p.banca)
      and (p.scope_banca is null or e.banca_id = p.scope_banca or q.prior_exam_id is null)
      and (p.year is null or e.year = p.year)
      and (p.organization is null or public.fold_text(e.organization) like '%' || public.fold_text(p.organization) || '%')
      and (p.role is null or public.fold_text(e.role) like '%' || public.fold_text(p.role) || '%')
      and (p.subjects is null or q.subject_id = any (p.subjects))
      and (p.topic is null or q.subject_topic_id = p.topic)
      and (p.format is null or q.format = p.format)
      and (p.difficulty is null or q.difficulty = p.difficulty)
      and (p.origin is null or q.origin = p.origin)
      and (not p.mine or q.owner_id = (select auth.uid()))
      and (p.q is null or q.search @@ websearch_to_tsquery('portuguese', p.q))
      and (
        p.situation is null
        or (p.situation = 'unanswered' and l.question_id is null)
        or (p.situation = 'right' and l.correct is true)
        or (p.situation = 'wrong' and l.correct is false)
        or (p.situation = 'difficult' and m.difficult)
        or (p.situation = 'review' and m.review)
        or (p.situation = 'favorite' and m.favorite)
      )
  )
  select m.id, count(*) over () as total
  from matched m
  order by m.exam_year desc nulls last, m.number nulls last, m.created_at desc, m.id
  limit greatest(least(page_size, 200), 1) offset greatest(page_offset, 0);
$$;

