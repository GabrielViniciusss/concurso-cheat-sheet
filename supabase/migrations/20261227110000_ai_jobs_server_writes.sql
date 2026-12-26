-- A job's state steers server writes made with the service role (the shared edital cache, question edits). Letting
-- people write it let anyone store a fake reading under the SHA of a real edital. From now on they only read and
-- delete their jobs; the server inserts and updates them, always scoped to the caller (src/lib/ai/jobs.ts).

revoke insert (kind, target_id, total_steps, state) on table public.ai_jobs from authenticated;
revoke update (status, step, total_steps, state, error) on table public.ai_jobs from authenticated;
revoke insert, update on table public.ai_jobs from authenticated;

drop policy "ai_jobs: owner inserts" on public.ai_jobs;
drop policy "ai_jobs: owner updates" on public.ai_jobs;
