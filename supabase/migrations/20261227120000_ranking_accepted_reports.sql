-- A report took the question out of the reporter's ranking at once, so reporting every wrong answer gave 100%.
-- Reports still leave the reporter's own statistics (Desempenho); the ranking now drops only annulled questions and
-- questions whose report the admin accepted, for everyone (decision 0012).

alter table public.question_reports
  add column accepted boolean,
  add constraint question_reports_accepted_when_resolved check (accepted is null or resolved_at is not null);
comment on column public.question_reports.accepted is
  'Set by the admin when closing: true = the question has a problem and leaves the ranking for everyone; false = dismissed';
create index question_reports_accepted_idx on public.question_reports (question_id) where accepted;

grant update (accepted) on table public.question_reports to authenticated; -- the policy lets only the admin update

-- An accepted report must stay: the reporter withdraws only an open one.
drop policy "question_reports: reporter withdraws" on public.question_reports;
create policy "question_reports: reporter withdraws" on public.question_reports for delete to authenticated
  using (user_id = (select auth.uid()) and resolved_at is null);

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
