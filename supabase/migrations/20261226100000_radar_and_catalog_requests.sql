-- Stage 7 (spec §4.2): the Radar of open concursos, synced once a day by the server from isolated sources, and the
-- requests to put a person's own concurso in the shared catalog (the "catalog" source of the Radar).

-- Sources: one row per adapter, with the state of its last sync. Shown on the Radar ("fonte, última atualização").
create table public.radar_sources (
  source text primary key check (source in ('catalog', 'dou', 'pci')),
  label text not null check (char_length(label) between 1 and 80),
  url text check (url is null or url ~* '^https?://'),
  last_run_at timestamptz,
  last_ok_at timestamptz,
  last_error text check (last_error is null or char_length(last_error) <= 2000),
  item_count integer not null default 0 check (item_count >= 0)
);
alter table public.radar_sources enable row level security;
revoke all on table public.radar_sources from anon, authenticated;
grant select on table public.radar_sources to authenticated;
grant all on table public.radar_sources to service_role;
create policy "radar_sources: signed-in people read" on public.radar_sources for select to authenticated using (true);

insert into public.radar_sources (source, label, url) values
  ('catalog', 'Catálogo do site', null),
  ('dou', 'Diário Oficial da União', 'https://www.in.gov.br/'),
  ('pci', 'PCI Concursos', 'https://www.pciconcursos.com.br/');

-- Items: what the Radar lists. Written only by the server (service_role); people read what is not hidden.
create table public.radar_items (
  id uuid primary key default gen_random_uuid(),
  source text not null references public.radar_sources (source) on delete cascade,
  external_id text not null check (char_length(external_id) between 1 and 200),
  title text not null check (char_length(trim(title)) between 1 and 300),
  organization text check (organization is null or char_length(organization) <= 300),
  banca text check (banca is null or char_length(banca) <= 120),
  roles text[] not null default '{}' check (cardinality(roles) <= 200),
  vacancies text check (vacancies is null or char_length(vacancies) <= 500),
  salary_text text check (salary_text is null or char_length(salary_text) <= 500),
  salary_max numeric(12, 2) check (salary_max is null or salary_max >= 0),
  education text[] not null default '{}' check (education <@ array['fundamental', 'medio', 'superior']::text[]),
  uf text check (uf is null or uf ~ '^[A-Z]{2}$'),
  region text check (region is null or region in ('norte', 'nordeste', 'centro-oeste', 'sudeste', 'sul', 'nacional')),
  area text check (area is null or char_length(area) <= 120),
  opens_at date,
  closes_at date,
  page_url text check (page_url is null or page_url ~* '^https?://'),
  edital_url text check (edital_url is null or edital_url ~* '^https?://'),
  published_on date,
  summary text check (summary is null or char_length(summary) <= 4000),
  exam_id uuid references public.exams (id) on delete set null,
  hidden boolean not null default false,
  first_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, external_id)
);
alter table public.radar_items enable row level security;
create trigger radar_items_set_updated_at before update on public.radar_items
  for each row execute function public.set_updated_at();
create index radar_items_closes_at_idx on public.radar_items (closes_at);
create index radar_items_uf_idx on public.radar_items (uf);
create index radar_items_exam_id_idx on public.radar_items (exam_id);

revoke all on table public.radar_items from anon, authenticated;
grant select on table public.radar_items to authenticated;
grant update (hidden) on table public.radar_items to authenticated;
grant all on table public.radar_items to service_role;

create policy "radar_items: read visible, admin all" on public.radar_items for select to authenticated
  using (not hidden or (select public.is_admin()));
create policy "radar_items: admin hides" on public.radar_items for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Requests to publish a private concurso in the shared catalog. The creator asks; an admin decides.
create table public.exam_publication_requests (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams (id) on delete cascade,
  requested_by uuid default auth.uid() references auth.users (id) on delete set null,
  note text not null default '' check (char_length(note) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decision_note text not null default '' check (char_length(decision_note) <= 1000),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.exam_publication_requests enable row level security;
create unique index exam_publication_requests_one_pending on public.exam_publication_requests (exam_id)
  where status = 'pending';
create index exam_publication_requests_requested_by_idx on public.exam_publication_requests (requested_by);

revoke all on table public.exam_publication_requests from anon, authenticated;
grant select, delete on table public.exam_publication_requests to authenticated;
grant insert (exam_id, note) on table public.exam_publication_requests to authenticated;
grant update (status, decision_note, decided_at) on table public.exam_publication_requests to authenticated;
grant all on table public.exam_publication_requests to service_role;

create policy "exam_publication_requests: requester or admin reads" on public.exam_publication_requests
  for select to authenticated
  using (requested_by = (select auth.uid()) or (select public.is_admin()));
create policy "exam_publication_requests: creator asks for a private exam" on public.exam_publication_requests
  for insert to authenticated
  with check (
    requested_by = (select auth.uid())
    and status = 'pending'
    and exists (
      select 1 from public.exams e
      where e.id = exam_id and e.created_by = (select auth.uid()) and not e.is_public
    )
  );
create policy "exam_publication_requests: admin decides" on public.exam_publication_requests
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "exam_publication_requests: requester withdraws a pending one" on public.exam_publication_requests
  for delete to authenticated
  using (requested_by = (select auth.uid()) and status = 'pending');
