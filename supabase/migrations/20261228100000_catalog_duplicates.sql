-- The same concurso sent by several people (decision 0013): private copies are found by the edital's SHA-256 or by
-- a normalized title + organization; an admin publishes one or tells the owners of the others to join the catalog's.

-- "Same concurso" key ---------------------------------------------------------------------------------------------
-- Lowercase, without accents (NFD minus combining marks), spaces collapsed and trimmed.
create or replace function public.match_text(p_text text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(btrim(regexp_replace(
    regexp_replace(normalize(coalesce(p_text, ''), nfd), '[\u0300-\u036f]', '', 'g'),
    '\s+', ' ', 'g')));
$$;

create or replace function public.exam_match_key(p_title text, p_organization text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select public.match_text(p_title) || '|' || public.match_text(p_organization);
$$;

revoke all on function public.match_text(text) from public, anon;
revoke all on function public.exam_match_key(text, text) from public, anon;
grant execute on function public.match_text(text) to authenticated, service_role;
grant execute on function public.exam_match_key(text, text) to authenticated, service_role;

create index exams_public_match_key_idx on public.exams (public.exam_match_key(title, organization)) where is_public;

-- Catalog concursos that look like a private one ----------------------------------------------------------------------
-- Security invoker: the caller must be able to read the private concurso (its creator or an admin); public ones are
-- readable by anyone signed in.
create or replace function public.catalog_matches(p_exam uuid)
returns table (id uuid, title text, organization text, same_edital boolean)
language sql
stable
set search_path = ''
as $$
  select p.id, p.title, p.organization,
    coalesce(e.edital_sha256 is not null and p.edital_sha256 = e.edital_sha256, false) as same_edital
  from public.exams e
  join public.exams p
    on p.is_public
    and p.id <> e.id
    and (
      (e.edital_sha256 is not null and p.edital_sha256 = e.edital_sha256)
      or public.exam_match_key(p.title, p.organization) = public.exam_match_key(e.title, e.organization)
    )
  where e.id = p_exam and not e.is_public
  order by 4 desc, p.created_at desc
  limit 5;
$$;

revoke all on function public.catalog_matches(uuid) from public, anon;
grant execute on function public.catalog_matches(uuid) to authenticated, service_role;

-- Admin overview of private concursos ---------------------------------------------------------------------------------
-- Member counts and "already notified" need rows the admin cannot read through RLS (user_exams, notifications), so
-- this is security definer and returns nothing unless the caller is an admin.
create or replace function public.admin_private_exams()
returns table (
  id uuid,
  title text,
  organization text,
  banca text,
  edital_sha256 text,
  has_edital boolean,
  roles integer,
  members integer,
  created_by uuid,
  created_at timestamptz,
  match_key text,
  pending_request_id uuid,
  catalog_id uuid,
  catalog_title text,
  catalog_same_edital boolean,
  notified_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    e.id, e.title, e.organization, b.name, e.edital_sha256, e.edital_path is not null,
    (select count(*)::integer from public.exam_roles r where r.exam_id = e.id),
    (select count(*)::integer from public.user_exams u where u.exam_id = e.id),
    e.created_by, e.created_at,
    public.exam_match_key(e.title, e.organization),
    (select q.id from public.exam_publication_requests q where q.exam_id = e.id and q.status = 'pending' limit 1),
    m.id, m.title, m.same_edital,
    (select n.created_at from public.notifications n
      where n.user_id = e.created_by and n.dedupe_key = 'catalog_duplicate:' || e.id || ':' || m.id)
  from public.exams e
  left join public.bancas b on b.id = e.banca_id
  left join lateral (select c.id, c.title, c.same_edital from public.catalog_matches(e.id) c limit 1) m on true
  where not e.is_public and (select public.is_admin())
  order by e.created_at desc
  limit 1000;
$$;

revoke all on function public.admin_private_exams() from public, anon;
grant execute on function public.admin_private_exams() to authenticated, service_role;

-- New notice kind: "this concurso is in the catalog, join it" ---------------------------------------------------------
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'forum_reply', 'registration_deadline', 'exam_date', 'edital_update', 'new_prior_exam', 'radar_match',
  'catalog_decision', 'material_shared', 'catalog_duplicate'
));
