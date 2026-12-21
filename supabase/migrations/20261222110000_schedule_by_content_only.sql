-- The schedule is planned by content per day only (owner's decision, docs/decisions/0007): people take
-- different times to cover the same content, so a plan by hours does not hold. Drops the mode and the
-- per-block minutes added in 20261222100000_schedules.sql (no real data used them yet).

alter table public.schedules drop column mode;
alter table public.schedule_blocks drop column minutes;
drop type public.schedule_mode;

-- Column grants listed the dropped columns; restate them.
revoke insert, update on table public.schedules from authenticated;
grant insert (user_exam_id, status) on table public.schedules to authenticated;
grant update (status) on table public.schedules to authenticated;

revoke insert, update on table public.schedule_blocks from authenticated;
grant insert (session_id, discipline, title, focus, position) on table public.schedule_blocks to authenticated;
grant update (session_id, discipline, title, focus, position, done_at) on table public.schedule_blocks to authenticated;
