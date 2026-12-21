-- This project does not grant table privileges by default, so the server-side
-- (secret key) role gets explicit access. RLS still applies to everyone else.
grant usage on schema public to service_role;
grant all on table public.profiles to service_role;
grant execute on function public.tables_without_rls() to service_role;
grant execute on function public.is_admin() to service_role;
grant execute on function public.display_names(uuid[]) to service_role;
