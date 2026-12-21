-- Stage 2: catalog concursos (shared), "my concurso" (private) and the materials library (private).
--
-- A concurso typed in by hand is a catalog row that only its creator sees (is_public = false) and edits.
-- An admin (or, later, the radar and the edital reader) makes it public; from then on only admins edit it,
-- so corrections from users go through review.

create type public.material_kind as enum ('markdown', 'pdf', 'link', 'note');
create type public.content_author as enum ('user', 'ai');

-- Bancas (shared) ---------------------------------------------------------------

create table public.bancas (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  website text check (website is null or website ~* '^https?://'),
  created_at timestamptz not null default now()
);

create unique index bancas_name_key on public.bancas (lower(trim(name)));
alter table public.bancas enable row level security;

revoke all on table public.bancas from anon, authenticated;
grant select on table public.bancas to authenticated;
grant all on table public.bancas to service_role;

create policy "bancas: signed-in users read" on public.bancas for select to authenticated using (true);

-- Find a banca by name (case-insensitive) or create it. Users never insert into bancas directly.
create or replace function public.ensure_banca(banca_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean text := nullif(regexp_replace(trim(banca_name), '\s+', ' ', 'g'), '');
  found uuid;
begin
  if clean is null then
    return null;
  end if;
  select id into found from public.bancas where lower(trim(name)) = lower(clean);
  if found is null then
    insert into public.bancas (name) values (left(clean, 80))
    on conflict (lower(trim(name))) do nothing
    returning id into found;
    if found is null then
      select id into found from public.bancas where lower(trim(name)) = lower(clean);
    end if;
  end if;
  return found;
end;
$$;

revoke all on function public.ensure_banca(text) from public, anon;
grant execute on function public.ensure_banca(text) to authenticated, service_role;

-- Catalog concursos (shared once public) ----------------------------------------------

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 120),
  organization text check (organization is null or char_length(organization) <= 160),
  banca_id uuid references public.bancas (id) on delete set null,
  official_url text check (official_url is null or official_url ~* '^https?://'),
  edital_path text,
  edital_version integer not null default 1 check (edital_version >= 1),
  registration_end date,
  exam_date date,
  is_public boolean not null default false,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on column public.exams.edital_path is 'Object name in the editais bucket: <uploader id>/<file>.pdf';
create index exams_created_by_idx on public.exams (created_by);
create unique index exams_edital_path_key on public.exams (edital_path);

alter table public.exams enable row level security;
create trigger exams_set_updated_at before update on public.exams
  for each row execute function public.set_updated_at();

create or replace function public.can_read_exam(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.exams e
    where e.id = target
      and (e.is_public or e.created_by = (select auth.uid()) or public.is_admin())
  );
$$;

create or replace function public.can_edit_exam(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.exams e
    where e.id = target
      and ((e.created_by = (select auth.uid()) and not e.is_public) or public.is_admin())
  );
$$;

revoke all on function public.can_read_exam(uuid) from public, anon;
revoke all on function public.can_edit_exam(uuid) from public, anon;
grant execute on function public.can_read_exam(uuid) to authenticated, service_role;
grant execute on function public.can_edit_exam(uuid) to authenticated, service_role;

revoke all on table public.exams from anon, authenticated;
grant select, delete on table public.exams to authenticated;
grant insert (title, organization, banca_id, official_url, edital_path, registration_end, exam_date)
  on table public.exams to authenticated;
grant update (title, organization, banca_id, official_url, edital_path, edital_version, registration_end, exam_date)
  on table public.exams to authenticated;
grant all on table public.exams to service_role;

create policy "exams: read public, own or as admin" on public.exams for select to authenticated
  using (is_public or created_by = (select auth.uid()) or (select public.is_admin()));

create policy "exams: create private ones" on public.exams for insert to authenticated
  with check (created_by = (select auth.uid()) and not is_public);

create policy "exams: creator edits while private, admin always" on public.exams for update to authenticated
  using ((created_by = (select auth.uid()) and not is_public) or (select public.is_admin()))
  with check ((created_by = (select auth.uid()) and not is_public) or (select public.is_admin()));

create policy "exams: creator deletes while private, admin always" on public.exams for delete to authenticated
  using ((created_by = (select auth.uid()) and not is_public) or (select public.is_admin()));

-- Cargos and their exam rules -----------------------------------------------------

create table public.exam_roles (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 160),
  vacancies text check (vacancies is null or char_length(vacancies) <= 120),
  salary text check (salary is null or char_length(salary) <= 120),
  rules jsonb not null default '{}'::jsonb check (jsonb_typeof(rules) = 'object'),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, exam_id)
);

comment on column public.exam_roles.rules is 'Exam rules (blocks, weights, format, penalty, minimums, duration, discursive). Shape: src/lib/exams/rules.ts';
create index exam_roles_exam_idx on public.exam_roles (exam_id);

alter table public.exam_roles enable row level security;
create trigger exam_roles_set_updated_at before update on public.exam_roles
  for each row execute function public.set_updated_at();

revoke all on table public.exam_roles from anon, authenticated;
grant select, insert, delete on table public.exam_roles to authenticated;
grant update (name, vacancies, salary, rules, position) on table public.exam_roles to authenticated;
grant all on table public.exam_roles to service_role;

create policy "exam_roles: read with the exam" on public.exam_roles for select to authenticated
  using ((select public.can_read_exam(exam_id)));
create policy "exam_roles: insert when the exam is editable" on public.exam_roles for insert to authenticated
  with check ((select public.can_edit_exam(exam_id)));
create policy "exam_roles: update when the exam is editable" on public.exam_roles for update to authenticated
  using ((select public.can_edit_exam(exam_id)))
  with check ((select public.can_edit_exam(exam_id)));
create policy "exam_roles: delete when the exam is editable" on public.exam_roles for delete to authenticated
  using ((select public.can_edit_exam(exam_id)));

-- Topics of the edital (per cargo) --------------------------------------------------

create table public.edital_topics (
  id uuid primary key default gen_random_uuid(),
  role_id uuid not null references public.exam_roles (id) on delete cascade,
  discipline text not null check (char_length(trim(discipline)) between 1 and 160),
  text text not null check (char_length(trim(text)) between 1 and 2000),
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create index edital_topics_role_idx on public.edital_topics (role_id, position);
alter table public.edital_topics enable row level security;

create or replace function public.role_exam(target uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select exam_id from public.exam_roles where id = target;
$$;

revoke all on function public.role_exam(uuid) from public, anon;
grant execute on function public.role_exam(uuid) to authenticated, service_role;

revoke all on table public.edital_topics from anon, authenticated;
grant select, insert, delete on table public.edital_topics to authenticated;
grant update (discipline, text, position) on table public.edital_topics to authenticated;
grant all on table public.edital_topics to service_role;

create policy "edital_topics: read with the exam" on public.edital_topics for select to authenticated
  using ((select public.can_read_exam(public.role_exam(role_id))));
create policy "edital_topics: insert when the exam is editable" on public.edital_topics for insert to authenticated
  with check ((select public.can_edit_exam(public.role_exam(role_id))));
create policy "edital_topics: update when the exam is editable" on public.edital_topics for update to authenticated
  using ((select public.can_edit_exam(public.role_exam(role_id))))
  with check ((select public.can_edit_exam(public.role_exam(role_id))));
create policy "edital_topics: delete when the exam is editable" on public.edital_topics for delete to authenticated
  using ((select public.can_edit_exam(public.role_exam(role_id))));

-- My concurso (private) ---------------------------------------------------------------

create table public.user_exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exam_id uuid not null references public.exams (id) on delete cascade,
  role_id uuid not null,
  preferences jsonb not null default '{}'::jsonb check (jsonb_typeof(preferences) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- the cargo must belong to the same concurso; NO ACTION lets an exam delete cascade through both
  foreign key (role_id, exam_id) references public.exam_roles (id, exam_id),
  unique (user_id, role_id)
);

create index user_exams_user_idx on public.user_exams (user_id);
create index user_exams_role_idx on public.user_exams (role_id, exam_id);
alter table public.user_exams enable row level security;
create trigger user_exams_set_updated_at before update on public.user_exams
  for each row execute function public.set_updated_at();

revoke all on table public.user_exams from anon, authenticated;
grant select, delete on table public.user_exams to authenticated;
grant insert (exam_id, role_id, preferences) on table public.user_exams to authenticated;
grant update (preferences) on table public.user_exams to authenticated;
grant all on table public.user_exams to service_role;

create policy "user_exams: owner reads" on public.user_exams for select to authenticated
  using (user_id = (select auth.uid()));
create policy "user_exams: owner adds a readable exam" on public.user_exams for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.can_read_exam(exam_id)));
create policy "user_exams: owner updates" on public.user_exams for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "user_exams: owner deletes" on public.user_exams for delete to authenticated
  using (user_id = (select auth.uid()));

-- Materials (private) -------------------------------------------------------------------

create table public.materials (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind public.material_kind not null,
  title text not null check (char_length(trim(title)) between 1 and 200),
  content text check (content is null or char_length(content) <= 500000),
  url text check (url is null or url ~* '^https?://'),
  file_path text,
  file_size bigint check (file_size is null or file_size >= 0),
  source_material_id uuid references public.materials (id) on delete set null,
  ai_generated boolean not null default false,
  reviewed boolean not null default true,
  current_version integer not null default 1 check (current_version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (kind in ('markdown', 'note') and content is not null)
    or (kind = 'link' and url is not null)
    or (kind = 'pdf' and file_path is not null)
  ),
  check (file_path is null or split_part(file_path, '/', 1) = owner_id::text)
);

comment on column public.materials.file_path is 'Object name in the materials bucket: <owner id>/<file>.pdf';
create index materials_owner_idx on public.materials (owner_id, updated_at desc);
alter table public.materials enable row level security;
create trigger materials_set_updated_at before update on public.materials
  for each row execute function public.set_updated_at();

revoke all on table public.materials from anon, authenticated;
grant select, delete on table public.materials to authenticated;
grant insert (kind, title, content, url, file_path, file_size, source_material_id, ai_generated, reviewed)
  on table public.materials to authenticated;
grant update (title, content, url, reviewed, ai_generated, current_version) on table public.materials to authenticated;
grant all on table public.materials to service_role;

create policy "materials: owner reads" on public.materials for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "materials: owner inserts" on public.materials for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "materials: owner updates" on public.materials for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "materials: owner deletes" on public.materials for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Version history (immutable) ---------------------------------------------------------

create table public.material_versions (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.materials (id) on delete cascade,
  version integer not null check (version >= 1),
  content text not null,
  author_kind public.content_author not null default 'user',
  created_at timestamptz not null default now(),
  unique (material_id, version)
);

alter table public.material_versions enable row level security;

revoke all on table public.material_versions from anon, authenticated;
grant select, insert on table public.material_versions to authenticated;
grant all on table public.material_versions to service_role;

create policy "material_versions: owner reads" on public.material_versions for select to authenticated
  using (exists (select 1 from public.materials m where m.id = material_id and m.owner_id = (select auth.uid())));
create policy "material_versions: owner appends" on public.material_versions for insert to authenticated
  with check (exists (select 1 from public.materials m where m.id = material_id and m.owner_id = (select auth.uid())));

-- First version is written together with the material.
create or replace function public.material_first_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.content is not null then
    insert into public.material_versions (material_id, version, content, author_kind)
    values (new.id, 1, new.content, case when new.ai_generated then 'ai' else 'user' end::public.content_author);
  end if;
  return new;
end;
$$;

create trigger materials_first_version after insert on public.materials
  for each row execute function public.material_first_version();

-- Saving text content always appends a version, atomically. Runs with the caller's rights (RLS applies).
create or replace function public.save_material_version(
  p_material_id uuid,
  p_content text,
  p_author public.content_author default 'user'
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  saved integer;
begin
  update public.materials
  set content = p_content,
      current_version = current_version + 1,
      ai_generated = ai_generated or p_author = 'ai',
      reviewed = case when p_author = 'ai' then false else reviewed end
  where id = p_material_id and kind in ('markdown', 'note')
  returning current_version into saved;

  if saved is null then
    raise exception 'material not found' using errcode = 'P0002';
  end if;

  insert into public.material_versions (material_id, version, content, author_kind)
  values (p_material_id, saved, p_content, p_author);
  return saved;
end;
$$;

revoke all on function public.save_material_version(uuid, text, public.content_author) from public, anon;
grant execute on function public.save_material_version(uuid, text, public.content_author) to authenticated, service_role;

-- Material ↔ my concurso (N:N) and material ↔ edital topic ----------------------------------

create table public.user_exam_materials (
  user_exam_id uuid not null references public.user_exams (id) on delete cascade,
  material_id uuid not null references public.materials (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_exam_id, material_id)
);

create index user_exam_materials_material_idx on public.user_exam_materials (material_id);
alter table public.user_exam_materials enable row level security;

revoke all on table public.user_exam_materials from anon, authenticated;
grant select, insert, delete on table public.user_exam_materials to authenticated;
grant all on table public.user_exam_materials to service_role;

create policy "user_exam_materials: owner reads" on public.user_exam_materials for select to authenticated
  using (exists (select 1 from public.user_exams ue where ue.id = user_exam_id and ue.user_id = (select auth.uid())));
create policy "user_exam_materials: owner links own rows" on public.user_exam_materials for insert to authenticated
  with check (
    exists (select 1 from public.user_exams ue where ue.id = user_exam_id and ue.user_id = (select auth.uid()))
    and exists (select 1 from public.materials m where m.id = material_id and m.owner_id = (select auth.uid()))
  );
create policy "user_exam_materials: owner unlinks" on public.user_exam_materials for delete to authenticated
  using (exists (select 1 from public.user_exams ue where ue.id = user_exam_id and ue.user_id = (select auth.uid())));

create table public.material_topics (
  material_id uuid not null references public.materials (id) on delete cascade,
  topic_id uuid not null references public.edital_topics (id) on delete cascade,
  sections text check (sections is null or char_length(sections) <= 200),
  created_at timestamptz not null default now(),
  primary key (material_id, topic_id)
);

comment on column public.material_topics.sections is 'Optional section numbers of the material, e.g. "1, 3-5"';
create index material_topics_topic_idx on public.material_topics (topic_id);
alter table public.material_topics enable row level security;

revoke all on table public.material_topics from anon, authenticated;
grant select, insert, delete on table public.material_topics to authenticated;
grant update (sections) on table public.material_topics to authenticated;
grant all on table public.material_topics to service_role;

create policy "material_topics: owner reads" on public.material_topics for select to authenticated
  using (exists (select 1 from public.materials m where m.id = material_id and m.owner_id = (select auth.uid())));
create policy "material_topics: owner links readable topics" on public.material_topics for insert to authenticated
  with check (
    exists (select 1 from public.materials m where m.id = material_id and m.owner_id = (select auth.uid()))
    and exists (select 1 from public.edital_topics t where t.id = topic_id)
  );
create policy "material_topics: owner updates" on public.material_topics for update to authenticated
  using (exists (select 1 from public.materials m where m.id = material_id and m.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.materials m where m.id = material_id and m.owner_id = (select auth.uid())));
create policy "material_topics: owner unlinks" on public.material_topics for delete to authenticated
  using (exists (select 1 from public.materials m where m.id = material_id and m.owner_id = (select auth.uid())));

-- Storage: PDFs go straight from the browser to these buckets --------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('materials', 'materials', false, 52428800, array['application/pdf']),
  ('editais', 'editais', false, 52428800, array['application/pdf'])
on conflict (id) do nothing;

create policy "materials bucket: owner reads" on storage.objects for select to authenticated
  using (bucket_id = 'materials' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "materials bucket: owner uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'materials' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "materials bucket: owner deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'materials' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Editais: the uploader always; anyone who can read a concurso pointing at the file (exams RLS decides).
create policy "editais bucket: uploader or readers of the concurso" on storage.objects for select to authenticated
  using (
    bucket_id = 'editais'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (select 1 from public.exams e where e.edital_path = objects.name)
    )
  );
create policy "editais bucket: uploads into own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'editais' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "editais bucket: uploader deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'editais' and (storage.foldername(name))[1] = (select auth.uid())::text);
