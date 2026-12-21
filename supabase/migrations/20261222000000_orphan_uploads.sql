-- PDFs go from the browser to Storage before the form is saved. If the form is never saved,
-- the file is referenced by nothing. The daily cleanup (src/app/api/cron/limpar-uploads) lists
-- these with this function and removes them through the Storage API.

create or replace function public.orphan_uploads(min_age interval default interval '24 hours', max_rows integer default 1000)
returns table (bucket_id text, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.bucket_id, o.name
  from storage.objects o
  where o.bucket_id in ('materials', 'editais')
    and o.created_at < now() - min_age
    and not exists (select 1 from public.materials m where m.file_path = o.name and o.bucket_id = 'materials')
    and not exists (select 1 from public.exams e where e.edital_path = o.name and o.bucket_id = 'editais')
  order by o.created_at
  limit max_rows;
$$;

revoke all on function public.orphan_uploads(interval, integer) from public, anon, authenticated;
grant execute on function public.orphan_uploads(interval, integer) to service_role;
