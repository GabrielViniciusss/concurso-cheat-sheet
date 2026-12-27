-- Review of own questions proposed to the bank (decision 0016). "Propor ao banco" only set proposed_at; nobody
-- reviewed it. An admin now accepts or rejects the proposal through review_question_proposal:
-- - accepted: the same row becomes a shared question (origin 'community', no owner), credited to its author by
--   created_by, so the author's answers, lists, marks and doubts keep pointing at it; the author no longer edits it;
-- - rejected: it stays private to its author, proposed_at is cleared and they may edit and propose again.
-- Either way the author gets a 'question_proposal' notice. The ranking counts an accepted proposal for everyone but
-- its author, and only answers given after the acceptance (the author wrote the key; before, it was private).

alter table public.questions
  add column proposal_reviewed_at timestamptz,
  add column proposal_reviewed_by uuid references auth.users (id) on delete set null;

alter table public.questions
  add constraint questions_community_accepted check (origin <> 'community' or proposal_reviewed_at is not null);

comment on column public.questions.proposal_reviewed_at is
  'Last admin decision on a proposal: when a manual question was accepted (origin community) or rejected';

grant select (proposal_reviewed_at) on table public.questions to authenticated;

create index questions_proposed_idx on public.questions (proposed_at) where origin = 'manual' and proposed_at is not null;

-- Accepted proposals are part of the shared bank.
drop policy "questions: own, bank, own unreviewed inédita or as admin" on public.questions;
create policy "questions: own, bank, own unreviewed inédita or as admin" on public.questions for select to authenticated
  using (
    owner_id = (select auth.uid())
    or (select public.is_admin())
    or (
      owner_id is null and not hidden
      and (
        (origin = 'ai' and (review_status = 'approved' or created_by = (select auth.uid())))
        or origin = 'community'
        or exists (select 1 from public.prior_exams e where e.id = questions.prior_exam_id)
      )
    )
  );

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'forum_reply', 'registration_deadline', 'exam_date', 'edital_update', 'new_prior_exam', 'radar_match',
  'catalog_decision', 'material_shared', 'catalog_duplicate', 'inedita_review', 'question_proposal'
));

-- seen_updated_at: the version the admin read. If the author edited the question since, nothing changes (40001), so
-- the admin never accepts a key they did not see.
create or replace function public.review_question_proposal(question_id uuid, accept boolean, seen_updated_at timestamptz)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  q record;
  stamp text := to_char(clock_timestamp() at time zone 'UTC', 'YYYYMMDDHH24MISSUS');
begin
  if not public.is_admin() then
    raise exception 'Só administradores revisam questões propostas' using errcode = '42501';
  end if;
  select id, owner_id, updated_at into q
  from public.questions
  where id = review_question_proposal.question_id and origin = 'manual' and proposed_at is not null
  for update;
  if not found then
    return false;
  end if;
  if q.updated_at <> seen_updated_at then
    raise exception 'A questão mudou desde que foi aberta' using errcode = '40001';
  end if;

  if accept then
    update public.questions
    set origin = 'community', owner_id = null, created_by = q.owner_id,
        proposal_reviewed_at = now(), proposal_reviewed_by = (select auth.uid())
    where id = q.id;
  else
    update public.questions
    set proposed_at = null, proposal_reviewed_at = now(), proposal_reviewed_by = (select auth.uid())
    where id = q.id;
  end if;

  if q.owner_id is distinct from (select auth.uid()) then
    perform public.notify(
      q.owner_id,
      'question_proposal',
      case when accept then 'Sua questão entrou no banco' else 'Sua questão não entrou no banco' end,
      case
        when accept then 'Um administrador conferiu a questão que você propôs. Agora todos podem resolvê-la, com o seu nome.'
        else 'Um administrador conferiu a questão que você propôs e ela continua só com você. Você pode editar e propor de novo.'
      end,
      '/questoes/' || q.id,
      'question_proposal:' || q.id || ':' || case when accept then 'accepted' else 'rejected' end || ':' || stamp
    );
  end if;
  return true;
end;
$$;

revoke all on function public.review_question_proposal(uuid, boolean, timestamptz) from public, anon;
grant execute on function public.review_question_proposal(uuid, boolean, timestamptz) to authenticated, service_role;

-- Ranking: same as 20261228130000, plus accepted proposals (for everyone but their author, answered after acceptance).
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
      -- published (while in review its uploader could still change the key), an approved inédita, or an accepted
      -- proposal answered after acceptance by anyone but its author (who wrote the key).
      and (
        (q.origin = 'original' and e.status = 'published' and a.answered_at >= e.published_at)
        or (q.origin = 'ai' and q.review_status = 'approved')
        or (q.origin = 'community' and a.answered_at >= q.proposal_reviewed_at and a.user_id is distinct from q.created_by)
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
