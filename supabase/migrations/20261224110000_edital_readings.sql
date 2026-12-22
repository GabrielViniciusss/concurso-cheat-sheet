-- Stage 5: an edital is read by the AI once. The reading is kept by the file's SHA-256, so the same PDF sent by
-- anyone reuses it (spec §4.3, "edital lido uma vez só"). Only the server touches this table: it checks that
-- the caller uploaded the file before reading or writing the entry.

create table public.edital_readings (
  sha256 text primary key check (sha256 ~ '^[0-9a-f]{64}$'),
  pages integer not null,
  general jsonb,
  roles jsonb not null default '{}'::jsonb,
  model text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on column public.edital_readings.general is 'Concurso data and the list of cargos, each value with its page';
comment on column public.edital_readings.roles is 'Content and rules per cargo, keyed by the folded cargo name, read on demand';
alter table public.edital_readings enable row level security;
create trigger edital_readings_set_updated_at before update on public.edital_readings
  for each row execute function public.set_updated_at();

revoke all on table public.edital_readings from anon, authenticated;
grant all on table public.edital_readings to service_role;

-- The catalog remembers which file a concurso came from, to offer the existing concurso instead of a new one.
alter table public.exams add column edital_sha256 text check (edital_sha256 ~ '^[0-9a-f]{64}$');
create index exams_edital_sha256_idx on public.exams (edital_sha256) where edital_sha256 is not null;
grant insert (edital_sha256), update (edital_sha256) on table public.exams to authenticated;
