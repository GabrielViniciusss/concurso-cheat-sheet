-- An edital being read by the AI belongs to no concurso yet: its reading job keeps the file for a week.
-- Readings left behind for a month go away, which frees their file for the next cleanup.

create or replace function public.orphan_uploads(min_age interval default interval '24 hours', max_rows integer default 1000)
returns table (bucket_id text, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.bucket_id, o.name
  from storage.objects o
  where o.bucket_id in ('materials', 'editais', 'provas')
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
  order by o.created_at
  limit max_rows;
$$;

revoke all on function public.orphan_uploads(interval, integer) from public, anon, authenticated;
grant execute on function public.orphan_uploads(interval, integer) to service_role;

create or replace function public.delete_stale_ai_jobs(max_age interval default interval '30 days')
returns integer
language sql
security definer
set search_path = ''
as $$
  with gone as (delete from public.ai_jobs where updated_at < now() - max_age returning 1)
  select count(*)::integer from gone;
$$;

revoke all on function public.delete_stale_ai_jobs(interval) from public, anon, authenticated;
grant execute on function public.delete_stale_ai_jobs(interval) to service_role;
