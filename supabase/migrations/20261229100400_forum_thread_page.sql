-- The question forum and the concurso forum loaded at most 500 posts and sorted them in the page, so anything older
-- was out of reach. forum_thread_page returns one page of discussions (root posts) already in the page's order:
-- pinned first, then the most useful (ties by latest activity) or the latest activity; last activity is the newest
-- reply the caller can see, or the root itself. A deleted root stays only while it has a reply not deleted (same rule
-- as buildThreads in src/lib/forum/model.ts). Runs as the caller, so RLS hides what it hides on the page (hidden
-- posts of others). `total` is the number of discussions across all pages.
create or replace function public.forum_thread_page(
  target_question uuid,
  target_exam uuid,
  role_filter uuid default null,
  sort text default 'recent',
  page_size integer default 50,
  page_offset integer default 0
)
returns table (id uuid, last_activity timestamptz, total bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  with roots as (
    select p.id, p.pinned, p.useful_count, p.created_at, p.deleted_at,
      greatest(p.created_at, (select max(r.created_at) from public.forum_posts r where r.parent_id = p.id)) as last_activity
    from public.forum_posts p
    where p.parent_id is null
      and num_nonnulls(target_question, target_exam) = 1
      and (target_question is null or p.question_id = target_question)
      and (target_exam is null or p.exam_id = target_exam)
      and (role_filter is null or p.role_id is null or p.role_id = role_filter)
  ),
  shown as (
    select * from roots t
    where t.deleted_at is null
      or exists (select 1 from public.forum_posts r where r.parent_id = t.id and r.deleted_at is null)
  )
  select s.id, s.last_activity, count(*) over () as total
  from shown s
  order by s.pinned desc,
    case when sort = 'useful' then s.useful_count end desc nulls last,
    s.last_activity desc,
    s.created_at desc,
    s.id
  limit greatest(least(page_size, 2000), 1) offset greatest(page_offset, 0);
$$;

revoke all on function public.forum_thread_page(uuid, uuid, uuid, text, integer, integer) from public, anon;
grant execute on function public.forum_thread_page(uuid, uuid, uuid, text, integer, integer) to authenticated, service_role;
