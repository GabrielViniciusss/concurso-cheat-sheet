-- Stage 5: one chat per concurso (spec §6), private. A message from the AI keeps the provider turns behind it
-- (tool calls and their results), replayed as history on the next message; what the person sees is `content`.

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  user_exam_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) <= 40000),
  turns jsonb,
  proposal_ids uuid[] not null default '{}',
  sources jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  foreign key (user_exam_id, user_id) references public.user_exams (id, user_id) on delete cascade
);

comment on column public.chat_messages.turns is 'Provider-neutral turns of an AI answer (assistant and tool), for the history';
comment on column public.chat_messages.sources is 'Material sections the answer used: [{materialId, title, section}]';
create index chat_messages_exam_idx on public.chat_messages (user_exam_id, created_at);
alter table public.chat_messages enable row level security;

revoke all on table public.chat_messages from anon, authenticated;
grant select, delete on table public.chat_messages to authenticated;
grant insert (user_exam_id, role, content, turns, proposal_ids, sources) on table public.chat_messages to authenticated;
grant all on table public.chat_messages to service_role;

create policy "chat_messages: owner reads" on public.chat_messages for select to authenticated
  using (user_id = (select auth.uid()));
create policy "chat_messages: owner writes" on public.chat_messages for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "chat_messages: owner deletes" on public.chat_messages for delete to authenticated
  using (user_id = (select auth.uid()));
