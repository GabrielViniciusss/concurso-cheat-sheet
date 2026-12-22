-- Stage 5: what every AI feature stands on. Usage per person and month (the quota), a global ledger (the cap),
-- proposals (the AI proposes, the person accepts or rejects) and long tasks split into steps with saved progress.

-- Usage ----------------------------------------------------------------------------------------

create table public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  month date not null,
  requests integer not null default 0,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, month)
);

comment on table public.ai_usage is 'Tokens spent per person and month (Brasília calendar); written only by record_ai_usage';
alter table public.ai_usage enable row level security;
revoke all on table public.ai_usage from anon, authenticated;
grant select on table public.ai_usage to authenticated;
grant all on table public.ai_usage to service_role;
create policy "ai_usage: owner reads" on public.ai_usage for select to authenticated
  using (user_id = (select auth.uid()));

-- Kept apart from ai_usage so deleting an account does not give the month's budget back.
create table public.ai_usage_global (
  month date primary key,
  requests integer not null default 0,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.ai_usage_global enable row level security;
revoke all on table public.ai_usage_global from anon, authenticated;
grant all on table public.ai_usage_global to service_role;

create or replace function public.ai_month()
returns date
language sql
stable
set search_path = ''
as $$
  select date_trunc('month', now() at time zone 'America/Sao_Paulo')::date;
$$;

grant execute on function public.ai_month() to authenticated, service_role;

create or replace function public.record_ai_usage(p_user uuid, p_input bigint, p_output bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m date := public.ai_month();
begin
  insert into public.ai_usage as u (user_id, month, requests, input_tokens, output_tokens)
  values (p_user, m, 1, greatest(p_input, 0), greatest(p_output, 0))
  on conflict (user_id, month) do update
    set requests = u.requests + 1,
        input_tokens = u.input_tokens + excluded.input_tokens,
        output_tokens = u.output_tokens + excluded.output_tokens,
        updated_at = now();
  insert into public.ai_usage_global as g (month, requests, input_tokens, output_tokens)
  values (m, 1, greatest(p_input, 0), greatest(p_output, 0))
  on conflict (month) do update
    set requests = g.requests + 1,
        input_tokens = g.input_tokens + excluded.input_tokens,
        output_tokens = g.output_tokens + excluded.output_tokens,
        updated_at = now();
end;
$$;

revoke all on function public.record_ai_usage(uuid, bigint, bigint) from public, anon, authenticated;
grant execute on function public.record_ai_usage(uuid, bigint, bigint) to service_role;

-- Proposals ------------------------------------------------------------------------------------

create type public.ai_proposal_status as enum ('pending', 'accepted', 'rejected');

create table public.ai_proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  user_exam_id uuid,
  kind text not null check (kind ~ '^[a-z_]{1,40}$'),
  title text not null check (char_length(title) between 1 and 200),
  summary text not null default '' check (char_length(summary) <= 4000),
  payload jsonb not null,
  status public.ai_proposal_status not null default 'pending',
  result jsonb,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  updated_at timestamptz not null default now(),
  foreign key (user_exam_id, user_id) references public.user_exams (id, user_id) on delete cascade
);

comment on table public.ai_proposals is 'What the AI wants to change; nothing changes until the owner accepts (payload is validated again then)';
create index ai_proposals_user_idx on public.ai_proposals (user_id, status, created_at desc);
create index ai_proposals_exam_idx on public.ai_proposals (user_exam_id, status) where user_exam_id is not null;
alter table public.ai_proposals enable row level security;
create trigger ai_proposals_set_updated_at before update on public.ai_proposals
  for each row execute function public.set_updated_at();

revoke all on table public.ai_proposals from anon, authenticated;
grant select, delete on table public.ai_proposals to authenticated;
grant insert (user_exam_id, kind, title, summary, payload) on table public.ai_proposals to authenticated;
grant update (status, result, decided_at) on table public.ai_proposals to authenticated;
grant all on table public.ai_proposals to service_role;

create policy "ai_proposals: owner reads" on public.ai_proposals for select to authenticated
  using (user_id = (select auth.uid()));
create policy "ai_proposals: owner inserts" on public.ai_proposals for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "ai_proposals: owner decides" on public.ai_proposals for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ai_proposals: owner deletes" on public.ai_proposals for delete to authenticated
  using (user_id = (select auth.uid()));

-- Long tasks -----------------------------------------------------------------------------------

create type public.ai_job_status as enum ('running', 'done', 'failed');

create table public.ai_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind ~ '^[a-z_]{1,40}$'),
  target_id uuid,
  status public.ai_job_status not null default 'running',
  step integer not null default 0,
  total_steps integer not null default 1,
  state jsonb not null default '{}'::jsonb,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.ai_jobs is 'A long AI task split into steps; each request runs one step and saves state, so reloading resumes it';
create index ai_jobs_user_idx on public.ai_jobs (user_id, kind, target_id, created_at desc);
alter table public.ai_jobs enable row level security;
create trigger ai_jobs_set_updated_at before update on public.ai_jobs
  for each row execute function public.set_updated_at();

revoke all on table public.ai_jobs from anon, authenticated;
grant select, delete on table public.ai_jobs to authenticated;
grant insert (kind, target_id, total_steps, state) on table public.ai_jobs to authenticated;
grant update (status, step, total_steps, state, error) on table public.ai_jobs to authenticated;
grant all on table public.ai_jobs to service_role;

create policy "ai_jobs: owner reads" on public.ai_jobs for select to authenticated
  using (user_id = (select auth.uid()));
create policy "ai_jobs: owner inserts" on public.ai_jobs for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "ai_jobs: owner updates" on public.ai_jobs for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ai_jobs: owner deletes" on public.ai_jobs for delete to authenticated
  using (user_id = (select auth.uid()));
