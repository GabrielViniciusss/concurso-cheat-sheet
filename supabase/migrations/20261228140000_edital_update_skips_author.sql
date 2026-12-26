-- Whoever publishes a retificação was told about it too, in their own avisos. Skip the caller; the other members are
-- still told. auth.uid() is the session that bumped edital_version (null for the service role, which tells everyone).
create or replace function public.exams_notify_edital_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  ue record;
begin
  if new.edital_version > old.edital_version then
    for ue in
      select id, user_id from public.user_exams
      where exam_id = new.id and user_id is distinct from (select auth.uid())
    loop
      perform public.notify(ue.user_id, 'edital_update', 'Edital retificado: ' || new.title,
        'Saiu uma nova versão do edital. Veja o que mudou.',
        '/concursos/' || ue.id || '/edital/versoes#versao-' || new.edital_version,
        'edital_update:' || new.id || ':' || new.edital_version);
    end loop;
  end if;
  return new;
end;
$$;
