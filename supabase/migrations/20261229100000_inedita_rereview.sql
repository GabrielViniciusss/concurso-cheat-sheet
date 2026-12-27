-- A rejected inédita could not be revisited: review_ineditas only moves pending ones. set_inedita_review now moves
-- an inédita between review states, from a state the caller names (so two admins acting at once do not undo each
-- other): pending -> approved/rejected (the queue) and rejected -> approved/pending (the "Recusadas" view).
-- reviewed_at/reviewed_by always record the last review action, sending back to the queue included.
-- The notice's dedupe key carried only the first question id, so a second decision on the same inédita (rejected,
-- then approved) was swallowed; it now carries the new status and the moment of the review.

create or replace function public.set_inedita_review(question_ids uuid[], from_status text, to_status text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  ids uuid[];
  creators uuid[];
  r record;
  stamp text := to_char(clock_timestamp() at time zone 'UTC', 'YYYYMMDDHH24MISSUS');
begin
  if not public.is_admin() then
    raise exception 'Só administradores revisam inéditas' using errcode = '42501';
  end if;
  if not ((from_status = 'pending' and to_status in ('approved', 'rejected'))
    or (from_status = 'rejected' and to_status in ('approved', 'pending'))) then
    raise exception 'Mudança de revisão inválida' using errcode = '22023';
  end if;

  with done as (
    update public.questions
    set review_status = to_status,
        reviewed_at = now(),
        reviewed_by = (select auth.uid())
    where id = any (question_ids) and origin = 'ai' and review_status = from_status
    returning id, created_by
  )
  select coalesce(array_agg(id), '{}'), coalesce(array_agg(created_by), '{}') into ids, creators from done;

  for r in
    select u.creator, count(*)::int as n, min(u.id::text)::uuid as first_id
    from unnest(ids, creators) as u (id, creator)
    where u.creator is not null and u.creator is distinct from (select auth.uid())
    group by u.creator
  loop
    perform public.notify(
      r.creator,
      'inedita_review',
      case
        when to_status = 'approved' and r.n = 1 then 'Sua inédita foi aprovada'
        when to_status = 'approved' then r.n || ' inéditas suas foram aprovadas'
        when to_status = 'rejected' and r.n = 1 then 'Sua inédita foi recusada'
        when to_status = 'rejected' then r.n || ' inéditas suas foram recusadas'
        when r.n = 1 then 'Sua inédita voltou para a revisão'
        else r.n || ' inéditas suas voltaram para a revisão'
      end,
      case
        when to_status = 'approved' and r.n = 1 then 'Agora ela está no banco para todos e conta no ranking.'
        when to_status = 'approved' then 'Agora elas estão no banco para todos e contam no ranking.'
        when to_status = 'rejected' and r.n = 1 then 'Ela continua só com você, marcada como recusada, e não conta no ranking.'
        when to_status = 'rejected' then 'Elas continuam só com você, marcadas como recusadas, e não contam no ranking.'
        when r.n = 1 then 'A recusa foi revista. Até a nova decisão, ela continua só com você.'
        else 'A recusa foi revista. Até a nova decisão, elas continuam só com você.'
      end,
      case when to_status = 'approved' and r.n > 1 then '/questoes?origem=ai' else '/questoes/' || r.first_id end,
      'inedita_review:' || to_status || ':' || r.first_id || ':' || stamp
    );
  end loop;
  return cardinality(ids);
end;
$$;

revoke all on function public.set_inedita_review(uuid[], text, text) from public, anon;
grant execute on function public.set_inedita_review(uuid[], text, text) to authenticated, service_role;

-- The queue's entry point keeps its meaning: it only touches pending inéditas.
create or replace function public.review_ineditas(question_ids uuid[], approve boolean)
returns integer
language sql
security definer
set search_path = ''
as $$
  select public.set_inedita_review(question_ids, 'pending', case when approve then 'approved' else 'rejected' end);
$$;

revoke all on function public.review_ineditas(uuid[], boolean) from public, anon;
grant execute on function public.review_ineditas(uuid[], boolean) to authenticated, service_role;

-- The "Recusadas" view lists the most recently rejected first.
create index questions_review_rejected_idx on public.questions (reviewed_at desc) where review_status = 'rejected';
