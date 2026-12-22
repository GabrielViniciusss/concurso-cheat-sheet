-- How many questions each prior exam has. PostgREST's embedded count needs select on the whole questions table,
-- which authenticated does not have (answer and explanation are column-protected). Runs as the caller: RLS decides.
create or replace function public.prior_exam_question_counts(exam_ids uuid[])
returns table (prior_exam_id uuid, questions bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select q.prior_exam_id, count(q.id)
  from public.questions q
  where q.prior_exam_id = any (exam_ids)
  group by q.prior_exam_id;
$$;

revoke all on function public.prior_exam_question_counts(uuid[]) from public, anon;
grant execute on function public.prior_exam_question_counts(uuid[]) to authenticated, service_role;
