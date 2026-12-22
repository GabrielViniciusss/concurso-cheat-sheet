-- Deleting an account cascades to its own questions and to its marks; the mark's delete trigger then tried to insert
-- a stats row for a question already gone, and the whole account deletion failed. Removing a mark only lowers an
-- existing count.
create or replace function public.count_difficult_mark()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  delta integer := 0;
  target uuid := coalesce(new.question_id, old.question_id);
begin
  if tg_op = 'INSERT' then
    delta := case when new.difficult then 1 else 0 end;
  elsif tg_op = 'DELETE' then
    delta := case when old.difficult then -1 else 0 end;
  else
    delta := (case when new.difficult then 1 else 0 end) - (case when old.difficult then 1 else 0 end);
  end if;
  if delta > 0 then
    insert into public.question_stats as s (question_id, difficult)
    values (target, delta)
    on conflict (question_id) do update set difficult = s.difficult + delta;
  elsif delta < 0 then
    update public.question_stats set difficult = greatest(difficult + delta, 0) where question_id = target;
  end if;
  return null;
end;
$$;
