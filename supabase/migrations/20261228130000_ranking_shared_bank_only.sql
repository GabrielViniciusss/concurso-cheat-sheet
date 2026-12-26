-- Questions typed in by hand counted in their author's ranking, and the author sets their answer key: creating easy
-- questions inflated the ranking, like reporting wrong answers did (decision 0012). Answers to a prior exam given
-- while it was still in review counted too, when its uploader could still change the key. The ranking now counts
-- only the shared bank (decision 0012, updated). Same body as 20261228110000 otherwise.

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
    left join public.prior_exams e on e.id = q.prior_exam_id
    cross join season s
    where a.first_attempt
      and a.correct is not null
      and q.status <> 'annulled'
      -- Only the shared bank, where nobody ranked sets the answer key: a published prior exam, answered after it was
      -- published (while in review its uploader could still change the key), or an approved inédita.
      and (
        (q.origin = 'original' and e.status = 'published' and a.answered_at >= e.published_at)
        or (q.origin = 'ai' and q.review_status = 'approved')
      )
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
