-- A topic that left the edital while materials or schedule blocks still linked to it is retired (decision 0015) so
-- the links survive. Once the last link goes, nothing needs it any more: it is deleted, so "Retirados do edital" and
-- the table do not keep dead topics forever.
--
-- Done by a statement trigger on the two link tables, right when the link goes (deleting a material, unlinking a
-- topic, removing a schedule block, deleting an account). The person who unlinks cannot delete a topic of a catalog
-- concurso under RLS, hence security definer; the function only deletes retired topics that nothing points at.
-- A daily sweep (the uploads cleanup cron) catches the rare case of a link removed while the topic was being retired.

create or replace function public.delete_unlinked_retired_topics(topic_ids uuid[] default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  delete from public.edital_topics t
  where t.retired_at is not null
    and (topic_ids is null or t.id = any (topic_ids))
    and not exists (select 1 from public.material_topics m where m.topic_id = t.id)
    and not exists (select 1 from public.schedule_block_topics s where s.topic_id = t.id);
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.delete_unlinked_retired_topics(uuid[]) from public, anon, authenticated;
grant execute on function public.delete_unlinked_retired_topics(uuid[]) to service_role;

create or replace function public.retired_topic_links_gone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ids uuid[];
begin
  select array_agg(distinct g.topic_id) into ids from gone g;
  if ids is not null then
    perform public.delete_unlinked_retired_topics(ids);
  end if;
  return null;
end;
$$;

revoke all on function public.retired_topic_links_gone() from public, anon, authenticated;
grant execute on function public.retired_topic_links_gone() to service_role;

create trigger material_topics_retired_cleanup
  after delete on public.material_topics
  referencing old table as gone
  for each statement execute function public.retired_topic_links_gone();

create trigger schedule_block_topics_retired_cleanup
  after delete on public.schedule_block_topics
  referencing old table as gone
  for each statement execute function public.retired_topic_links_gone();
