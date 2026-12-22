-- Stage 8 (spec §4.4, §4.9, §4.10): forum (per question and per catalog concurso) with votes, reports and
-- moderation; material sharing between accounts; in-site notifications; saved Radar filters.

-- Author names in the forum come from the existing public.display_names(user_ids) (base migration).

-- Notifications (private; written by triggers and by the server) -------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in (
    'forum_reply', 'registration_deadline', 'exam_date', 'edital_update', 'new_prior_exam', 'radar_match',
    'catalog_decision', 'material_shared'
  )),
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '' check (char_length(body) <= 1000),
  href text check (href is null or (href ~ '^/' and char_length(href) <= 500)),
  dedupe_key text check (dedupe_key is null or char_length(dedupe_key) <= 200),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.notifications enable row level security;
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create unique index notifications_dedupe on public.notifications (user_id, dedupe_key) where dedupe_key is not null;

revoke all on table public.notifications from anon, authenticated;
grant select, delete on table public.notifications to authenticated;
grant update (read_at) on table public.notifications to authenticated;
grant all on table public.notifications to service_role;

create policy "notifications: owner reads" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "notifications: owner marks read" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "notifications: owner deletes" on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

-- Internal: one notification, ignored when the same dedupe key was already sent to that person.
create or replace function public.notify(
  p_user uuid, p_kind text, p_title text, p_body text, p_href text, p_dedupe text default null
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_user is null then return; end if;
  insert into public.notifications (user_id, kind, title, body, href, dedupe_key)
  values (p_user, p_kind, left(p_title, 200), left(coalesce(p_body, ''), 1000), p_href, p_dedupe)
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
end;
$$;
revoke all on function public.notify(uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.notify(uuid, text, text, text, text, text) to service_role;

-- Forum ------------------------------------------------------------------------------------------------------
create table public.forum_blocks (
  user_id uuid primary key references auth.users (id) on delete cascade,
  reason text not null default '' check (char_length(reason) <= 1000),
  blocked_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.forum_blocks enable row level security;
revoke all on table public.forum_blocks from anon, authenticated;
grant select, insert, delete on table public.forum_blocks to authenticated;
grant all on table public.forum_blocks to service_role;
create policy "forum_blocks: the person or admin reads" on public.forum_blocks for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "forum_blocks: admin blocks" on public.forum_blocks for insert to authenticated
  with check ((select public.is_admin()));
create policy "forum_blocks: admin unblocks" on public.forum_blocks for delete to authenticated
  using ((select public.is_admin()));

create table public.forum_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid default auth.uid() references auth.users (id) on delete set null,
  question_id uuid references public.questions (id) on delete cascade,
  exam_id uuid references public.exams (id) on delete cascade,
  parent_id uuid references public.forum_posts (id) on delete cascade,
  role_id uuid references public.exam_roles (id) on delete set null,
  title text check (title is null or char_length(trim(title)) between 3 and 200),
  body text not null check (char_length(body) <= 10000),
  ai_answer boolean not null default false,
  status text not null default 'visible' check (status in ('visible', 'hidden')),
  pinned boolean not null default false,
  useful_count integer not null default 0 check (useful_count >= 0),
  reply_count integer not null default 0 check (reply_count >= 0),
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(question_id, exam_id) = 1),
  check (parent_id is null or title is null),
  check (deleted_at is not null or char_length(trim(body)) >= 1)
);
alter table public.forum_posts enable row level security;
create trigger forum_posts_set_updated_at before update on public.forum_posts
  for each row execute function public.set_updated_at();
create index forum_posts_question_idx on public.forum_posts (question_id, created_at) where question_id is not null;
create index forum_posts_exam_idx on public.forum_posts (exam_id, created_at) where exam_id is not null;
create index forum_posts_parent_idx on public.forum_posts (parent_id);
create index forum_posts_author_idx on public.forum_posts (author_id, created_at desc);

revoke all on table public.forum_posts from anon, authenticated;
grant select on table public.forum_posts to authenticated;
grant insert (question_id, exam_id, parent_id, role_id, title, body, ai_answer) on table public.forum_posts to authenticated;
grant update (title, body, deleted_at, status, pinned) on table public.forum_posts to authenticated;
grant delete on table public.forum_posts to authenticated;
grant all on table public.forum_posts to service_role;

create policy "forum_posts: read visible, own or as admin" on public.forum_posts for select to authenticated
  using (status = 'visible' or author_id = (select auth.uid()) or (select public.is_admin()));
-- Question forum: only questions of the shared bank. Concurso forum: only catalog (public) concursos.
create policy "forum_posts: write when not blocked" on public.forum_posts for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and not exists (select 1 from public.forum_blocks b where b.user_id = (select auth.uid()))
    and (
      (question_id is not null and exists (
        select 1 from public.questions q where q.id = forum_posts.question_id and q.owner_id is null))
      or (exam_id is not null and exists (
        select 1 from public.exams e where e.id = forum_posts.exam_id and e.is_public))
    )
  );
create policy "forum_posts: author or admin updates" on public.forum_posts for update to authenticated
  using (author_id = (select auth.uid()) or (select public.is_admin()))
  with check (author_id = (select auth.uid()) or (select public.is_admin()));
create policy "forum_posts: admin deletes" on public.forum_posts for delete to authenticated
  using ((select public.is_admin()));

-- Replies inherit the thread's target; a minute limit per author; the AI mark only from a saved doubt flow.
create or replace function public.forum_posts_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  parent public.forum_posts;
  recent integer;
begin
  if new.parent_id is not null then
    select * into parent from public.forum_posts where id = new.parent_id;
    if parent.id is null or parent.deleted_at is not null or parent.status <> 'visible' then
      raise exception 'forum: parent not available' using errcode = 'check_violation';
    end if;
    -- One level of replies: a reply to a reply hangs on the same root.
    if parent.parent_id is not null then
      new.parent_id := parent.parent_id;
    end if;
    new.question_id := parent.question_id;
    new.exam_id := parent.exam_id;
    new.role_id := parent.role_id;
    new.title := null;
  elsif new.exam_id is not null and new.title is null then
    raise exception 'forum: a concurso topic needs a title' using errcode = 'check_violation';
  end if;
  select count(*) into recent from public.forum_posts
   where author_id = new.author_id and created_at > now() - interval '1 minute';
  if recent >= 5 then
    raise exception 'forum: rate limited' using errcode = 'P0001', hint = 'rate_limited';
  end if;
  return new;
end;
$$;
create trigger forum_posts_before_insert before insert on public.forum_posts
  for each row execute function public.forum_posts_before_insert();

-- Authors edit and delete (soft) their own posts; only an admin hides or pins.
create or replace function public.forum_posts_before_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  admin boolean := public.is_admin();
begin
  if (new.status is distinct from old.status or new.pinned is distinct from old.pinned) and not admin then
    raise exception 'forum: only an admin moderates' using errcode = '42501';
  end if;
  if old.deleted_at is not null and not admin then
    raise exception 'forum: post deleted' using errcode = '42501';
  end if;
  if new.deleted_at is not null and old.deleted_at is null then
    new.body := '';
    new.title := case when old.title is null then null else 'Publicação apagada' end;
  elsif new.body is distinct from old.body or new.title is distinct from old.title then
    new.edited_at := now();
  end if;
  return new;
end;
$$;
create trigger forum_posts_before_update before update on public.forum_posts
  for each row execute function public.forum_posts_before_update();

-- Reply counts and the "someone answered you" notice.
create or replace function public.forum_posts_after_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  parent_author uuid;
  href text;
begin
  if new.parent_id is null then return new; end if;
  update public.forum_posts set reply_count = reply_count + 1 where id = new.parent_id
  returning author_id into parent_author;
  if parent_author is not null and parent_author is distinct from new.author_id then
    href := case
      when new.question_id is not null then '/questoes/' || new.question_id || '/forum#p-' || new.id
      else '/forum/' || new.parent_id || '#p-' || new.id
    end;
    perform public.notify(parent_author, 'forum_reply', 'Responderam sua publicação no fórum',
      left(new.body, 200), href, 'forum_reply:' || new.id);
  end if;
  return new;
end;
$$;
create trigger forum_posts_after_insert after insert on public.forum_posts
  for each row execute function public.forum_posts_after_insert();

create table public.forum_votes (
  post_id uuid not null references public.forum_posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.forum_votes enable row level security;
create index forum_votes_user_idx on public.forum_votes (user_id);
revoke all on table public.forum_votes from anon, authenticated;
grant select, insert, delete on table public.forum_votes to authenticated;
grant all on table public.forum_votes to service_role;
create policy "forum_votes: own" on public.forum_votes for select to authenticated
  using (user_id = (select auth.uid()));
create policy "forum_votes: vote on others' visible posts" on public.forum_votes for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.forum_posts p
      where p.id = forum_votes.post_id and p.status = 'visible' and p.deleted_at is null
        and p.author_id is distinct from (select auth.uid())
    )
  );
create policy "forum_votes: take back" on public.forum_votes for delete to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.forum_votes_count()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.forum_posts set useful_count = useful_count + 1 where id = new.post_id;
  else
    update public.forum_posts set useful_count = greatest(useful_count - 1, 0) where id = old.post_id;
  end if;
  return null;
end;
$$;
create trigger forum_votes_count after insert or delete on public.forum_votes
  for each row execute function public.forum_votes_count();

create table public.forum_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.forum_posts (id) on delete cascade,
  reporter_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reason text not null check (char_length(trim(reason)) between 3 and 1000),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (post_id, reporter_id)
);
alter table public.forum_reports enable row level security;
create index forum_reports_open_idx on public.forum_reports (created_at) where resolved_at is null;
revoke all on table public.forum_reports from anon, authenticated;
grant select on table public.forum_reports to authenticated;
grant insert (post_id, reason) on table public.forum_reports to authenticated;
grant update (resolved_at) on table public.forum_reports to authenticated;
grant all on table public.forum_reports to service_role;
create policy "forum_reports: reporter or admin reads" on public.forum_reports for select to authenticated
  using (reporter_id = (select auth.uid()) or (select public.is_admin()));
create policy "forum_reports: anyone reports a readable post" on public.forum_reports for insert to authenticated
  with check (reporter_id = (select auth.uid()) and exists (select 1 from public.forum_posts p where p.id = forum_reports.post_id));
create policy "forum_reports: admin resolves" on public.forum_reports for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Material sharing --------------------------------------------------------------------------------------------

create table public.material_shares (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recipient_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (material_id, recipient_id),
  check (owner_id <> recipient_id),
  foreign key (material_id, owner_id) references public.materials (id, owner_id) on delete cascade
);
alter table public.material_shares enable row level security;
create index material_shares_recipient_idx on public.material_shares (recipient_id, created_at desc);
revoke all on table public.material_shares from anon, authenticated;
grant select, delete on table public.material_shares to authenticated;
grant insert (material_id, recipient_id) on table public.material_shares to authenticated;
grant all on table public.material_shares to service_role;
create policy "material_shares: owner or recipient reads" on public.material_shares for select to authenticated
  using (owner_id = (select auth.uid()) or recipient_id = (select auth.uid()));
create policy "material_shares: owner shares" on public.material_shares for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "material_shares: owner or recipient removes" on public.material_shares for delete to authenticated
  using (owner_id = (select auth.uid()) or recipient_id = (select auth.uid()));

create policy "materials: recipients read shared" on public.materials for select to authenticated
  using (exists (
    select 1 from public.material_shares s where s.material_id = materials.id and s.recipient_id = (select auth.uid())
  ));
create policy "material_versions: recipients read shared" on public.material_versions for select to authenticated
  using (exists (
    select 1 from public.material_shares s
    where s.material_id = material_versions.material_id and s.recipient_id = (select auth.uid())
  ));

create or replace function public.material_shares_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  owner_name text;
  material_title text;
begin
  select display_name into owner_name from public.profiles where id = new.owner_id;
  select title into material_title from public.materials where id = new.material_id;
  perform public.notify(new.recipient_id, 'material_shared',
    coalesce(owner_name, 'Alguém') || ' compartilhou um material com você', material_title,
    '/materiais/' || new.material_id, 'material_shared:' || new.id);
  return new;
end;
$$;
create trigger material_shares_notify after insert on public.material_shares
  for each row execute function public.material_shares_notify();

-- Notices from catalog changes ----------------------------------------------------------------------------------
-- New edital version (retificação): everyone studying that concurso.
create or replace function public.exams_notify_edital_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  ue record;
begin
  if new.edital_version > old.edital_version then
    for ue in select id, user_id from public.user_exams where exam_id = new.id loop
      perform public.notify(ue.user_id, 'edital_update', 'Edital atualizado: ' || new.title,
        'Saiu uma nova versão do edital. Confira o que mudou.', '/concursos/' || ue.id || '/edital',
        'edital_update:' || new.id || ':' || new.edital_version);
    end loop;
  end if;
  return new;
end;
$$;
create trigger exams_notify_edital_update after update of edital_version on public.exams
  for each row execute function public.exams_notify_edital_update();

-- A prior exam published in the bank: people studying a concurso of that banca.
create or replace function public.prior_exams_notify_published()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  ue record;
  banca_name text;
begin
  if new.status = 'published' and old.status is distinct from 'published' and not new.hidden then
    select name into banca_name from public.bancas where id = new.banca_id;
    for ue in
      select distinct on (u.user_id) u.id, u.user_id
      from public.user_exams u join public.exams e on e.id = u.exam_id
      where e.banca_id = new.banca_id
    loop
      perform public.notify(ue.user_id, 'new_prior_exam',
        'Prova nova no banco: ' || coalesce(banca_name, 'banca') || ' ' || new.year,
        new.organization || ' · ' || new.role, '/questoes/provas/' || new.id, 'new_prior_exam:' || new.id);
    end loop;
  end if;
  return new;
end;
$$;
create trigger prior_exams_notify_published after update of status on public.prior_exams
  for each row execute function public.prior_exams_notify_published();

-- Catalog request decided: the person who asked.
create or replace function public.exam_publication_requests_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  exam_title text;
begin
  if new.status <> old.status and new.status in ('approved', 'rejected') then
    select title into exam_title from public.exams where id = new.exam_id;
    perform public.notify(new.requested_by, 'catalog_decision',
      case when new.status = 'approved' then 'Concurso aprovado no catálogo' else 'Pedido ao catálogo recusado' end,
      coalesce(exam_title, '') || case when new.decision_note <> '' then ': ' || new.decision_note else '' end,
      '/radar', 'catalog_decision:' || new.id);
  end if;
  return new;
end;
$$;
create trigger exam_publication_requests_notify after update of status on public.exam_publication_requests
  for each row execute function public.exam_publication_requests_notify();

-- Saved Radar filters (notice when a new concurso matches) -------------------------------------------------------
create table public.radar_saved_filters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  filter jsonb not null check (jsonb_typeof(filter) = 'object' and pg_column_size(filter) <= 4000),
  notify boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.radar_saved_filters enable row level security;
create index radar_saved_filters_user_idx on public.radar_saved_filters (user_id);
revoke all on table public.radar_saved_filters from anon, authenticated;
grant select, insert, update, delete on table public.radar_saved_filters to authenticated;
grant all on table public.radar_saved_filters to service_role;
create policy "radar_saved_filters: owner reads" on public.radar_saved_filters for select to authenticated
  using (user_id = (select auth.uid()));
create policy "radar_saved_filters: owner inserts" on public.radar_saved_filters for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "radar_saved_filters: owner updates" on public.radar_saved_filters for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "radar_saved_filters: owner deletes" on public.radar_saved_filters for delete to authenticated
  using (user_id = (select auth.uid()));
