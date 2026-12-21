-- Users created before the profile trigger existed get a profile too.
insert into public.profiles (id, display_name)
select u.id, left(coalesce(nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''), split_part(u.email, '@', 1), 'Estudante'), 60)
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);
