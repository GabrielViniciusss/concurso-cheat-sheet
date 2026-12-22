-- The server (service_role, no session) also moderates: the guard only knew admins by session.
create or replace function public.forum_posts_before_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  admin boolean := public.is_admin() or coalesce((select auth.role()), '') = 'service_role';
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
