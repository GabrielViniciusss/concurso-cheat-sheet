-- Stage 3: the schedule of "my concurso" (cronograma → sessões → blocos → leituras), all private.
--
-- Every row carries user_id, and a composite foreign key (parent_id, user_id) ties it to a parent of the
-- same user. Foreign key checks ignore RLS but compare user_id too, so a row can only hang from the
-- caller's own rows, and the policies stay a plain user_id = auth.uid().

create type public.schedule_mode as enum ('content', 'hours');
create type public.schedule_status as enum ('draft', 'active');
create type public.session_kind as enum ('study', 'mock', 'review', 'rest');

alter table public.user_exams add constraint user_exams_id_user_key unique (id, user_id);
alter table public.materials add constraint materials_id_owner_key unique (id, owner_id);

-- Schedules ----------------------------------------------------------------------------------

create table public.schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  user_exam_id uuid not null,
  mode public.schedule_mode not null default 'content',
  status public.schedule_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (user_exam_id, user_id) references public.user_exams (id, user_id) on delete cascade,
  unique (id, user_id)
);

comment on column public.schedules.status is 'draft = proposal not accepted yet (stage 5); at most one active per concurso';
create unique index schedules_one_active_idx on public.schedules (user_exam_id) where status = 'active';
create index schedules_user_exam_idx on public.schedules (user_exam_id, user_id);
alter table public.schedules enable row level security;
create trigger schedules_set_updated_at before update on public.schedules
  for each row execute function public.set_updated_at();

revoke all on table public.schedules from anon, authenticated;
grant select, delete on table public.schedules to authenticated;
grant insert (user_exam_id, mode, status) on table public.schedules to authenticated;
grant update (mode, status) on table public.schedules to authenticated;
grant all on table public.schedules to service_role;

create policy "schedules: owner reads" on public.schedules for select to authenticated
  using (user_id = (select auth.uid()));
create policy "schedules: owner inserts" on public.schedules for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "schedules: owner updates" on public.schedules for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "schedules: owner deletes" on public.schedules for delete to authenticated
  using (user_id = (select auth.uid()));

-- Sessions (one per day) ---------------------------------------------------------------------

create table public.schedule_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  schedule_id uuid not null,
  date date not null,
  title text not null default '' check (char_length(title) <= 120),
  kind public.session_kind not null default 'study',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (schedule_id, user_id) references public.schedules (id, user_id) on delete cascade,
  unique (schedule_id, date),
  unique (id, user_id)
);

create index schedule_sessions_schedule_user_idx on public.schedule_sessions (schedule_id, user_id);
alter table public.schedule_sessions enable row level security;
create trigger schedule_sessions_set_updated_at before update on public.schedule_sessions
  for each row execute function public.set_updated_at();

revoke all on table public.schedule_sessions from anon, authenticated;
grant select, delete on table public.schedule_sessions to authenticated;
grant insert (schedule_id, date, title, kind) on table public.schedule_sessions to authenticated;
grant update (date, title, kind) on table public.schedule_sessions to authenticated;
grant all on table public.schedule_sessions to service_role;

create policy "schedule_sessions: owner reads" on public.schedule_sessions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "schedule_sessions: owner inserts" on public.schedule_sessions for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "schedule_sessions: owner updates" on public.schedule_sessions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "schedule_sessions: owner deletes" on public.schedule_sessions for delete to authenticated
  using (user_id = (select auth.uid()));

-- Blocks (themes of the day) -----------------------------------------------------------------

create table public.schedule_blocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_id uuid not null,
  discipline text not null check (char_length(trim(discipline)) between 1 and 120),
  title text not null check (char_length(trim(title)) between 1 and 200),
  focus text check (focus is null or char_length(focus) <= 1000),
  minutes smallint check (minutes is null or minutes between 5 and 720),
  position smallint not null default 0,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (session_id, user_id) references public.schedule_sessions (id, user_id) on delete cascade,
  unique (id, user_id)
);

comment on column public.schedule_blocks.minutes is 'Planned time, used when the schedule is by hours';
create index schedule_blocks_session_idx on public.schedule_blocks (session_id, user_id, position);
alter table public.schedule_blocks enable row level security;
create trigger schedule_blocks_set_updated_at before update on public.schedule_blocks
  for each row execute function public.set_updated_at();

revoke all on table public.schedule_blocks from anon, authenticated;
grant select, delete on table public.schedule_blocks to authenticated;
grant insert (session_id, discipline, title, focus, minutes, position) on table public.schedule_blocks to authenticated;
grant update (session_id, discipline, title, focus, minutes, position, done_at) on table public.schedule_blocks to authenticated;
grant all on table public.schedule_blocks to service_role;

create policy "schedule_blocks: owner reads" on public.schedule_blocks for select to authenticated
  using (user_id = (select auth.uid()));
create policy "schedule_blocks: owner inserts" on public.schedule_blocks for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "schedule_blocks: owner updates" on public.schedule_blocks for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "schedule_blocks: owner deletes" on public.schedule_blocks for delete to authenticated
  using (user_id = (select auth.uid()));

-- Readings: material + exact sections --------------------------------------------------------

create table public.schedule_readings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  block_id uuid not null,
  material_id uuid not null,
  sections text check (sections is null or char_length(sections) <= 200),
  note text check (note is null or char_length(note) <= 500),
  position smallint not null default 0,
  created_at timestamptz not null default now(),
  foreign key (block_id, user_id) references public.schedule_blocks (id, user_id) on delete cascade,
  foreign key (material_id, user_id) references public.materials (id, owner_id) on delete cascade
);

comment on column public.schedule_readings.sections is 'Section numbers of the material, e.g. "1, 3-5"; null = the whole material';
create index schedule_readings_block_idx on public.schedule_readings (block_id, user_id);
create index schedule_readings_material_idx on public.schedule_readings (material_id, user_id);
alter table public.schedule_readings enable row level security;

revoke all on table public.schedule_readings from anon, authenticated;
grant select, delete on table public.schedule_readings to authenticated;
grant insert (block_id, material_id, sections, note, position) on table public.schedule_readings to authenticated;
grant all on table public.schedule_readings to service_role;

create policy "schedule_readings: owner reads" on public.schedule_readings for select to authenticated
  using (user_id = (select auth.uid()));
create policy "schedule_readings: owner inserts" on public.schedule_readings for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "schedule_readings: owner deletes" on public.schedule_readings for delete to authenticated
  using (user_id = (select auth.uid()));

-- Block ↔ edital topic ----------------------------------------------------------------------

create table public.schedule_block_topics (
  block_id uuid not null,
  topic_id uuid not null references public.edital_topics (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (block_id, topic_id),
  foreign key (block_id, user_id) references public.schedule_blocks (id, user_id) on delete cascade
);

create index schedule_block_topics_topic_idx on public.schedule_block_topics (topic_id);
create index schedule_block_topics_block_user_idx on public.schedule_block_topics (block_id, user_id);
alter table public.schedule_block_topics enable row level security;

revoke all on table public.schedule_block_topics from anon, authenticated;
grant select, insert, delete on table public.schedule_block_topics to authenticated;
grant all on table public.schedule_block_topics to service_role;

create policy "schedule_block_topics: owner reads" on public.schedule_block_topics for select to authenticated
  using (user_id = (select auth.uid()));
create policy "schedule_block_topics: owner links readable topics" on public.schedule_block_topics for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.edital_topics t where t.id = topic_id));
create policy "schedule_block_topics: owner unlinks" on public.schedule_block_topics for delete to authenticated
  using (user_id = (select auth.uid()));

-- Reorganizing: one transaction for a plan computed by src/lib/schedule/reorganize.ts ---------
--
-- p_plan = {
--   "sessions": [{ "id"?: uuid, "date"?: date, "title": text, "kind": session_kind, "blocks": [block id, …] }],
--   "delete":   [session id, …]
-- }
-- A session with id is updated (title, kind); without id it is created on "date". Its blocks are moved
-- there in the given order. Sessions in "delete" go only if no block is left in them.
-- Security invoker: RLS applies to every statement.

create or replace function public.apply_schedule_plan(p_schedule_id uuid, p_plan jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  s jsonb;
  v_session uuid;
  v_block text;
  v_position int;
begin
  if not exists (select 1 from public.schedules where id = p_schedule_id) then
    raise exception 'schedule not found' using errcode = 'P0002';
  end if;

  for s in select * from jsonb_array_elements(coalesce(p_plan -> 'sessions', '[]'::jsonb))
  loop
    v_session := null;
    if s ->> 'id' is not null then
      update public.schedule_sessions
         set title = coalesce(s ->> 'title', title), kind = coalesce((s ->> 'kind')::public.session_kind, kind)
       where id = (s ->> 'id')::uuid and schedule_id = p_schedule_id
      returning id into v_session;
    else
      insert into public.schedule_sessions (schedule_id, date, title, kind)
      values (p_schedule_id, (s ->> 'date')::date, coalesce(s ->> 'title', ''), coalesce((s ->> 'kind')::public.session_kind, 'study'))
      returning id into v_session;
    end if;
    if v_session is null then
      raise exception 'session not in this schedule' using errcode = 'P0002';
    end if;

    v_position := 0;
    for v_block in select jsonb_array_elements_text(coalesce(s -> 'blocks', '[]'::jsonb))
    loop
      update public.schedule_blocks
         set session_id = v_session, position = v_position
       where id = v_block::uuid
         and session_id in (select ss.id from public.schedule_sessions ss where ss.schedule_id = p_schedule_id);
      if not found then
        raise exception 'block not in this schedule' using errcode = 'P0002';
      end if;
      v_position := v_position + 1;
    end loop;
  end loop;

  delete from public.schedule_sessions ss
   where ss.schedule_id = p_schedule_id
     and ss.id in (select jsonb_array_elements_text(coalesce(p_plan -> 'delete', '[]'::jsonb))::uuid)
     and not exists (select 1 from public.schedule_blocks b where b.session_id = ss.id);
end;
$$;

revoke all on function public.apply_schedule_plan(uuid, jsonb) from public, anon;
grant execute on function public.apply_schedule_plan(uuid, jsonb) to authenticated, service_role;
