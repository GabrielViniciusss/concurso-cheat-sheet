-- Whoever generated inéditas did not learn when the admin reviewed them, so did not know when they started to count
-- for everyone. review_ineditas now sends one 'inedita_review' notice per creator and review (not one per question:
-- a batch approval would flood the avisos). The admin reviewing their own inéditas is not told.
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'forum_reply', 'registration_deadline', 'exam_date', 'edital_update', 'new_prior_exam', 'radar_match',
  'catalog_decision', 'material_shared', 'catalog_duplicate', 'inedita_review'
));

create or replace function public.review_ineditas(question_ids uuid[], approve boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  ids uuid[];
  creators uuid[];
  r record;
begin
  if not public.is_admin() then
    raise exception 'Só administradores revisam inéditas' using errcode = '42501';
  end if;
  with done as (
    update public.questions
    set review_status = case when approve then 'approved' else 'rejected' end,
        reviewed_at = now(),
        reviewed_by = (select auth.uid())
    where id = any (question_ids) and origin = 'ai' and review_status = 'pending'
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
        when approve and r.n = 1 then 'Sua inédita foi aprovada'
        when approve then r.n || ' inéditas suas foram aprovadas'
        when r.n = 1 then 'Sua inédita foi recusada'
        else r.n || ' inéditas suas foram recusadas'
      end,
      case
        when approve and r.n = 1 then 'Agora ela está no banco para todos e conta no ranking.'
        when approve then 'Agora elas estão no banco para todos e contam no ranking.'
        when r.n = 1 then 'Ela continua só com você, marcada como recusada, e não conta no ranking.'
        else 'Elas continuam só com você, marcadas como recusadas, e não contam no ranking.'
      end,
      case when approve and r.n > 1 then '/questoes?origem=ai' else '/questoes/' || r.first_id end,
      'inedita_review:' || r.first_id
    );
  end loop;
  return cardinality(ids);
end;
$$;

revoke all on function public.review_ineditas(uuid[], boolean) from public, anon;
grant execute on function public.review_ineditas(uuid[], boolean) to authenticated, service_role;
