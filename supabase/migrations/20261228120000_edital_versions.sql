-- Retificação do edital (spec §4.3): a new PDF becomes a new version of the concurso's edital, with what changed
-- (dates, cargo, rules per block, topics) kept for everyone who studies it. Whoever can edit the concurso registers
-- it (admin, or the creator while private); readers of the concurso read the published versions.
--
-- Topics that leave the edital stop being deleted when something points at them: materials and schedule blocks of
-- every member link to edital_topics with "on delete cascade", so a deletion by the editor silently erased other
-- people's links. They are retired instead (retired_at), and the screens list only active topics.

-- Retired topics --------------------------------------------------------------------------------------------------

alter table public.edital_topics add column retired_at timestamptz;
comment on column public.edital_topics.retired_at is
  'Set when the topic left the edital but materials or schedule blocks still link to it; null = in the edital';
create index edital_topics_active_idx on public.edital_topics (role_id, position) where retired_at is null;
grant update (retired_at) on table public.edital_topics to authenticated;

-- Removes topics from the edital of a concurso the caller can edit: the ones nothing links to are deleted, the
-- linked ones are retired. Links of other people are invisible to the caller under RLS, hence security definer.
create or replace function public.remove_edital_topics(topic_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.edital_topics t
  set retired_at = now()
  where t.id = any (topic_ids)
    and t.retired_at is null
    and public.can_edit_exam(public.role_exam(t.role_id))
    and (
      exists (select 1 from public.material_topics m where m.topic_id = t.id)
      or exists (select 1 from public.schedule_block_topics s where s.topic_id = t.id)
    );
  delete from public.edital_topics t
  where t.id = any (topic_ids)
    and t.retired_at is null
    and public.can_edit_exam(public.role_exam(t.role_id));
end;
$$;

revoke all on function public.remove_edital_topics(uuid[]) from public, anon;
grant execute on function public.remove_edital_topics(uuid[]) to authenticated, service_role;

-- Versions of the edital -------------------------------------------------------------------------------------------

create table public.exam_edital_versions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams (id) on delete cascade,
  version integer check (version >= 1),
  status text not null default 'draft' check (status in ('draft', 'published')),
  edital_path text,
  edital_sha256 text check (edital_sha256 ~ '^[0-9a-f]{64}$'),
  note text check (note is null or char_length(note) <= 2000),
  baseline jsonb check (baseline is null or jsonb_typeof(baseline) = 'object'),
  changes jsonb not null default '[]'::jsonb check (jsonb_typeof(changes) = 'array'),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  check ((status = 'draft') = (version is null)),
  unique (exam_id, version)
);

comment on table public.exam_edital_versions is
  'Edital history: a draft while a retification is under way, then a published version with what changed';
comment on column public.exam_edital_versions.baseline is
  'Snapshot of the concurso when the retification started (drafts only): dates, cargos, rules and topics';
comment on column public.exam_edital_versions.changes is
  'What changed against the previous version. Shape: EditalChange in src/lib/exams/retification.ts';

create unique index exam_edital_versions_one_draft on public.exam_edital_versions (exam_id) where status = 'draft';
create index exam_edital_versions_path_idx on public.exam_edital_versions (edital_path) where edital_path is not null;
alter table public.exam_edital_versions enable row level security;
create trigger exam_edital_versions_set_updated_at before update on public.exam_edital_versions
  for each row execute function public.set_updated_at();
-- Drafts are the only rows people write; the original version row is copied from exams by the publish function.
create trigger exam_edital_versions_paths_in_own_folder before insert or update of edital_path on public.exam_edital_versions
  for each row when (new.status = 'draft') execute function public.paths_in_own_folder('edital_path');

revoke all on table public.exam_edital_versions from anon, authenticated;
grant select, delete on table public.exam_edital_versions to authenticated;
grant insert (exam_id, edital_path, edital_sha256, note, baseline) on table public.exam_edital_versions to authenticated;
grant update (note) on table public.exam_edital_versions to authenticated;
grant all on table public.exam_edital_versions to service_role;

create policy "exam_edital_versions: readers see published, editors see drafts" on public.exam_edital_versions
  for select to authenticated
  using (
    (status = 'published' and (select public.can_read_exam(exam_edital_versions.exam_id)))
    or (select public.can_edit_exam(exam_edital_versions.exam_id))
  );
create policy "exam_edital_versions: editors start a draft" on public.exam_edital_versions for insert to authenticated
  with check (
    status = 'draft'
    and created_by = (select auth.uid())
    and (select public.can_edit_exam(exam_edital_versions.exam_id))
  );
create policy "exam_edital_versions: editors change a draft" on public.exam_edital_versions for update to authenticated
  using (status = 'draft' and (select public.can_edit_exam(exam_edital_versions.exam_id)))
  with check (status = 'draft' and (select public.can_edit_exam(exam_edital_versions.exam_id)));
create policy "exam_edital_versions: editors drop a draft" on public.exam_edital_versions for delete to authenticated
  using (status = 'draft' and (select public.can_edit_exam(exam_edital_versions.exam_id)));

-- Publishing: the draft becomes version edital_version + 1 and the concurso points at its PDF. Bumping
-- exams.edital_version fires exams_notify_edital_update, so every member gets the notice. The first time, the
-- edital the concurso had becomes a published row too, so the history keeps the original PDF.
create or replace function public.publish_edital_version(target uuid, version_changes jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  draft public.exam_edital_versions%rowtype;
  exam public.exams%rowtype;
  next_version integer;
begin
  select * into draft from public.exam_edital_versions v where v.id = target and v.status = 'draft' for update;
  if not found or not public.can_edit_exam(draft.exam_id) then
    raise exception 'Retificação não encontrada' using errcode = '42501';
  end if;
  if jsonb_typeof(version_changes) is distinct from 'array' then
    raise exception 'changes must be a json array' using errcode = '22023';
  end if;

  select * into exam from public.exams e where e.id = draft.exam_id for update;
  if not exists (select 1 from public.exam_edital_versions v where v.exam_id = exam.id and v.version = exam.edital_version) then
    insert into public.exam_edital_versions (exam_id, version, status, edital_path, edital_sha256, created_by, created_at, published_at)
    values (exam.id, exam.edital_version, 'published', exam.edital_path, exam.edital_sha256, exam.created_by, exam.created_at, exam.created_at);
  end if;

  next_version := exam.edital_version + 1;
  update public.exam_edital_versions
  set status = 'published', version = next_version, changes = version_changes, baseline = null, published_at = now()
  where id = target;
  update public.exams
  set edital_version = next_version,
      edital_path = coalesce(draft.edital_path, exams.edital_path),
      edital_sha256 = case when draft.edital_path is null then exams.edital_sha256 else draft.edital_sha256 end
  where id = exam.id;
  return next_version;
end;
$$;

revoke all on function public.publish_edital_version(uuid, jsonb) from public, anon;
grant execute on function public.publish_edital_version(uuid, jsonb) to authenticated, service_role;

-- PDFs of past versions stay readable by whoever reads the version (versions RLS decides).
create policy "editais bucket: readers of an edital version" on storage.objects for select to authenticated
  using (
    bucket_id = 'editais'
    and exists (select 1 from public.exam_edital_versions v where v.edital_path = objects.name)
  );

-- The edital_update notice lands on "O que mudou" ----------------------------------------------------------------

create or replace function public.exams_notify_edital_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  ue record;
begin
  if new.edital_version > old.edital_version then
    for ue in select id, user_id from public.user_exams where exam_id = new.id loop
      perform public.notify(ue.user_id, 'edital_update', 'Edital retificado: ' || new.title,
        'Saiu uma nova versão do edital. Veja o que mudou.',
        '/concursos/' || ue.id || '/edital/versoes#versao-' || new.edital_version,
        'edital_update:' || new.id || ':' || new.edital_version);
    end loop;
  end if;
  return new;
end;
$$;

-- PDFs of past versions are not orphans ----------------------------------------------------------------------------

create or replace function public.orphan_uploads(min_age interval default interval '24 hours', max_rows integer default 1000)
returns table (bucket_id text, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.bucket_id, o.name
  from storage.objects o
  where o.bucket_id in ('materials', 'editais', 'provas', 'simulados')
    and o.created_at < now() - min_age
    and not exists (select 1 from public.materials m where m.file_path = o.name and o.bucket_id = 'materials')
    and not exists (select 1 from public.exams e where e.edital_path = o.name and o.bucket_id = 'editais')
    and not exists (select 1 from public.exam_edital_versions v where v.edital_path = o.name and o.bucket_id = 'editais')
    and not exists (
      select 1 from public.ai_jobs j
      where j.state ->> 'path' = o.name and o.bucket_id = 'editais' and j.updated_at > now() - interval '7 days'
    )
    and not exists (
      select 1 from public.prior_exams p
      where (p.booklet_path = o.name or p.answer_key_path = o.name) and o.bucket_id = 'provas'
    )
    and not exists (select 1 from public.mock_exams s where s.sheet_path = o.name and o.bucket_id = 'simulados')
  order by o.created_at
  limit max_rows;
$$;

revoke all on function public.orphan_uploads(interval, integer) from public, anon, authenticated;
grant execute on function public.orphan_uploads(interval, integer) to service_role;
